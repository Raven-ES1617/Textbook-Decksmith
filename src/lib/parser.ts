import type { CardDraft, VerificationPack, WordCandidate } from './models.ts'
import { findSuggestions, isKnownToken, normalizeToken } from './verification.ts'

const WORD_REGEX = /[\p{L}\p{M}][\p{L}\p{M}'\u2019-]*/gu

interface BuildCardsOptions {
  pageContext?: string
  pack?: VerificationPack
}

function shouldSuggestWord(normalized: string, pack?: VerificationPack) {
  if (!pack || normalized.length < 2) {
    return false
  }

  if (!isKnownToken(normalized, pack)) {
    return true
  }

  if (normalized.length < 4) {
    return false
  }

  return (pack.tokenFrequency[normalized] ?? 0) <= 1
}

export function getWordSurface(word: WordCandidate) {
  return word.replacementChoice.trim() || word.word
}

export function countParseableLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.split(/\s+/).length >= 3).length
}

export function splitIntoSentences(text: string) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
}

export function extractUniqueWords(text: string, pack?: VerificationPack) {
  const sentences = splitIntoSentences(text)
  const found = new Map<string, WordCandidate>()

  for (const sentence of sentences) {
    const sentenceTokens = [...sentence.matchAll(WORD_REGEX)].map((match) => ({
      raw: match[0],
      normalized: normalizeToken(match[0]),
    }))

    sentenceTokens.forEach((token, index) => {
      if (!token.normalized || token.normalized.length < 2) {
        return
      }

      if (!found.has(token.normalized)) {
        const suggestions = shouldSuggestWord(token.normalized, pack)
          ? findSuggestions(token.normalized, pack!, {
              prev: sentenceTokens[index - 1]?.normalized,
              next: sentenceTokens[index + 1]?.normalized,
            }).filter((suggestion) => suggestion.score >= 0.55)
          : []

        found.set(token.normalized, {
          id: `word:${token.normalized}`,
          word: token.raw,
          normalized: token.normalized,
          occurrences: 1,
          context: sentence,
          selected: false,
          translationRu: pack?.glossary[token.normalized] ?? '',
          suggestions,
          replacementChoice: '',
        })
        return
      }

      const current = found.get(token.normalized)!
      current.occurrences += 1
    })
  }

  return [...found.values()].sort((left, right) =>
    left.normalized.localeCompare(right.normalized, undefined, { sensitivity: 'base' }),
  )
}

export function mergeWordCandidates(nextWords: WordCandidate[], previousWords: WordCandidate[]) {
  const previousByNormalized = new Map(previousWords.map((word) => [word.normalized, word]))

  return nextWords.map((word) => {
    const previous = previousByNormalized.get(word.normalized)

    if (!previous) {
      return word
    }

    return {
      ...word,
      id: previous.id,
      selected: previous.selected,
      replacementChoice: previous.replacementChoice,
      translationRu: previous.translationRu || word.translationRu,
    } satisfies WordCandidate
  })
}

export function buildCardsFromWords(words: WordCandidate[], confidence: number, options: BuildCardsOptions = {}) {
  return words
    .filter((word) => word.selected)
    .map((word) => {
      const term = getWordSurface(word)
      const normalizedTerm = normalizeToken(term)
      const context = ''
      const translationRu = word.translationRu || (options.pack?.glossary[normalizedTerm] ?? '')
      const definition = ''
      const notes = [`Occurs ${word.occurrences} time(s)`]

      if (word.context.trim()) {
        notes.push(`Source sentence: ${word.context}`)
      }

      if (options.pageContext?.trim()) {
        notes.push(`Page hint: ${options.pageContext}`)
      }

      if (word.replacementChoice.trim()) {
        notes.push(`Replacement selected: ${word.word} -> ${word.replacementChoice}`)
      }

      return {
        id: word.id,
        term,
        definition,
        context,
        translationRu,
        translationVariants: [],
        confidence,
        notes,
      } satisfies CardDraft
    })
}
