import { describe, expect, it } from 'vitest'
import { buildVerificationPack, findSuggestions, isKnownToken, mergeVerificationPacks, verifyText } from './verification.ts'

describe('verification pack', () => {
  it('builds token frequencies and glossary entries', () => {
    const pack = buildVerificationPack('freundlich\tдружелюбный\nfreundlich und ruhig', 'pack.tsv')

    expect(pack.totalTokens).toBeGreaterThan(0)
    expect(pack.glossary.freundlich).toBe('дружелюбный')
    expect(pack.tokenFrequency.freundlich).toBe(2)
    expect(isKnownToken('freundlich', pack)).toBe(true)
  })

  it('returns candidates sorted by score', () => {
    const pack = buildVerificationPack('freundlich ruhig ruhig', 'pack.txt')
    const suggestions = findSuggestions('frendlich', pack)

    expect(suggestions[0]?.candidate).toBe('freundlich')
  })

  it('merges known words and glossary from several packs', () => {
    const left = buildVerificationPack('mother\tмама', 'left.tsv')
    const right = buildVerificationPack('home home', 'right.txt')
    const merged = mergeVerificationPacks(left, right)

    expect(isKnownToken('mother', merged)).toBe(true)
    expect(isKnownToken('home', merged)).toBe(true)
    expect(merged.glossary.mother).toBe('мама')
  })

  it('auto-corrects obvious OCR noise when the confidence gap is large enough', () => {
    const pack = buildVerificationPack('freundlich freundlich freundlich', 'pack.txt')
    const result = verifyText('Frendlich', pack)

    expect(result.correctedText).toBe('Freundlich')
    expect(result.notes[0]).toContain('Auto-correction')
  })

  it('auto-corrects short OCR tokens when the candidate is one edit away', () => {
    const pack = buildVerificationPack('for for for go shopping shopping shopping', 'pack.txt')
    const result = verifyText('go fo shopping', pack)

    expect(result.correctedText).toBe('go for shopping')
    expect(result.notes[0]).toContain('"fo" -> "for"')
  })

  it('auto-corrects medium OCR distortions when the nearest candidate is strong enough', () => {
    const pack = buildVerificationPack('homework homework homework clock clock clock', 'pack.txt')
    const result = verifyText('my omewdrk at five ocock', pack)

    expect(result.correctedText).toBe('my homework at five clock')
    expect(result.notes).toEqual([
      'Auto-correction: "omewdrk" -> "homework"',
      'Auto-correction: "ocock" -> "clock"',
    ])
  })
})
