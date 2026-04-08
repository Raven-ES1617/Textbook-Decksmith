import type { VerificationPack } from './models.ts'
import { normalizeToken } from './verification.ts'

type FrequencyEntry = [rank: number, word: string, weight: number]

let builtinPackPromise: Promise<VerificationPack> | null = null
const EXTRA_BUILTIN_WORDS = [
  'andrew',
  'classroom',
  'clock',
  'computer',
  'dinner',
  'dog',
  'dress',
  'flowers',
  'form',
  'friend',
  'half',
  'homework',
  'lesson',
  'lessons',
  'listen',
  'mother',
  'music',
  'often',
  'past',
  'pupil',
  'quarter',
  'school',
  'shopping',
  'sometimes',
  'supper',
  'task',
  'tasks',
  'textbook',
  'walk',
  'wash',
  'watch',
  'water',
]

function buildTrigrams(token: string) {
  const normalized = normalizeToken(token)
  if (!normalized) {
    return []
  }

  if (normalized.length < 3) {
    return [normalized]
  }

  const padded = `^${normalized}$`
  const trigrams: string[] = []

  for (let index = 0; index <= padded.length - 3; index += 1) {
    trigrams.push(padded.slice(index, index + 3))
  }

  return trigrams
}

function scaleWeight(weight: number) {
  return Math.max(1, Math.round(weight * 1000))
}

function readDefaultExport<T>(module: T | { default: T }) {
  return (module as { default?: T }).default ?? (module as T)
}

export function getBuiltinVerificationPack() {
  if (!builtinPackPromise) {
    builtinPackPromise = Promise.all([
      import('@derock.ir/words-frequency'),
      import('../data/builtin-en-words.txt?raw'),
    ]).then(([frequencyModule, dictionaryModule]) => {
      const frequencyEntries = readDefaultExport<FrequencyEntry[]>(
        frequencyModule as FrequencyEntry[] | { default: FrequencyEntry[] },
      )
      const rawDictionary = readDefaultExport<string>(dictionaryModule as string | { default: string })
      const knownWords = new Set<string>(EXTRA_BUILTIN_WORDS)
      const tokenFrequency: Record<string, number> = {}
      const trigramIndex: Record<string, string[]> = {}

      frequencyEntries.forEach(([, rawWord, rawWeight]) => {
        const word = normalizeToken(rawWord)
        if (!word) {
          return
        }

        tokenFrequency[word] = Math.max(tokenFrequency[word] ?? 0, scaleWeight(rawWeight))
        knownWords.add(word)
      })

      EXTRA_BUILTIN_WORDS.forEach((word, index) => {
        const normalized = normalizeToken(word)

        if (!normalized) {
          return
        }

        tokenFrequency[normalized] = Math.max(tokenFrequency[normalized] ?? 0, 120 - index)
      })

      rawDictionary
        .split(/\r?\n/)
        .slice(1)
        .forEach((line) => {
          const [rawWord] = line.split('/')
          const word = normalizeToken(rawWord)

          if (!word || word.length < 2) {
            return
          }

          knownWords.add(word)
          tokenFrequency[word] = Math.max(tokenFrequency[word] ?? 0, 1)
        })

      ;[...knownWords].forEach((word) => {
        buildTrigrams(word).forEach((trigram) => {
          trigramIndex[trigram] = trigramIndex[trigram] ?? []
          if (!trigramIndex[trigram].includes(word)) {
            trigramIndex[trigram].push(word)
          }
        })
      })

      return {
        sourceLabel: 'Built-in compact English verification dictionary',
        tokenFrequency,
        bigramFrequency: {},
        trigramIndex,
        glossary: {},
        totalTokens: Object.values(tokenFrequency).reduce((sum, value) => sum + value, 0),
        knownWords,
      } satisfies VerificationPack
    })
  }

  return builtinPackPromise
}
