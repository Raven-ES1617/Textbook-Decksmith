import { describe, expect, it } from 'vitest'
import { buildCardsFromWords, extractUniqueWords, mergeWordCandidates } from './parser.ts'
import { buildVerificationPack } from './verification.ts'

describe('word extraction pipeline', () => {
  it('extracts unique words in alphabetical order', () => {
    const words = extractUniqueWords('Andrew walks home. Andrew helps mother.')

    expect(words.map((word) => word.normalized)).toEqual(['andrew', 'helps', 'home', 'mother', 'walks'])
    expect(words[0]?.occurrences).toBe(2)
    expect(words.every((word) => word.selected === false)).toBe(true)
  })

  it('fills translation from verification pack when available', () => {
    const pack = buildVerificationPack('mother\tмама', 'glossary.tsv')
    const words = extractUniqueWords('Mother helps mother.', pack)

    expect(words.find((word) => word.normalized === 'mother')?.translationRu).toBe('мама')
  })

  it('offers OCR suggestions for suspicious tokens and keeps replacement opt-in', () => {
    const pack = buildVerificationPack('wash wash wash dress dress dress homework homework homework', 'pack.txt')
    const words = extractUniqueWords('Wosh my adress and omewdrk.', pack)

    expect(words.find((word) => word.normalized === 'wosh')?.suggestions[0]?.candidate).toBe('wash')
    expect(words.find((word) => word.normalized === 'wosh')?.replacementChoice).toBe('')
  })

  it('offers suggestions for short suspicious OCR tokens', () => {
    const pack = buildVerificationPack('for for for to to go go shopping shopping', 'pack.txt')
    const words = extractUniqueWords('Sometime go fo shopping.', pack)

    expect(words.find((word) => word.normalized === 'fo')?.suggestions.length).toBeGreaterThan(0)
  })

  it('builds draft cards without auto-filled definition and context', () => {
    const words = extractUniqueWords('Andrew walks home.')
    const selectedWords = words.map((word) => ({ ...word, selected: true }))
    const cards = buildCardsFromWords(selectedWords, 91, {
      pageContext: 'Andrew talks about his routine.',
    })

    expect(cards).toHaveLength(3)
    expect(cards[0]?.definition).toBe('')
    expect(cards[0]?.context).toBe('')
    expect(cards[0]?.notes.some((note) => note.includes('Source sentence:'))).toBe(true)
  })

  it('preserves manual selection and replacement choices across word rebuilds', () => {
    const firstPass = extractUniqueWords('Wosh my face. Andrew walks home.')
    const edited = firstPass.map((word) =>
      word.normalized === 'wosh'
        ? {
            ...word,
            selected: true,
            replacementChoice: 'wash',
          }
        : word,
    )
    const rebuilt = extractUniqueWords('Wosh my face. Andrew walks home. Andrew helps mother.')
    const merged = mergeWordCandidates(rebuilt, edited)

    const preserved = merged.find((word) => word.normalized === 'wosh')

    expect(preserved?.selected).toBe(true)
    expect(preserved?.replacementChoice).toBe('wash')
    expect(preserved?.id).toBe('word:wosh')
  })
})
