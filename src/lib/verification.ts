import type { Suggestion, VerificationPack } from './models.ts'

const TOKEN_REGEX = /[\p{L}\p{M}\p{Nd}][\p{L}\p{M}\p{Nd}'\u2019-]*/gu
const CYRILLIC_REGEX = /[\p{Script=Cyrillic}]/u

export function normalizeToken(token: string) {
  return token
    .toLocaleLowerCase()
    .replace(/[\u2019']/g, "'")
    .replace(/^-+|-+$/g, '')
    .trim()
}

export function tokenize(text: string) {
  const matches = text.match(TOKEN_REGEX)
  return matches ? matches.map(normalizeToken).filter(Boolean) : []
}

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

function parseGlossaryLine(line: string) {
  const trimmed = line.trim()
  if (!trimmed) {
    return null
  }

  const tabParts = trimmed.split(/\t+/)
  if (tabParts.length >= 2) {
    return {
      left: tabParts[0].trim(),
      right: tabParts.slice(1).join(' ').trim(),
    }
  }

  const match = trimmed.match(/^(.+?)\s(?:-|\u2013|\u2014|:)\s(.+)$/u)
  if (!match) {
    return null
  }

  return {
    left: match[1].trim(),
    right: match[2].trim(),
  }
}

function flattenJsonStrings(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value]
  }

  if (Array.isArray(value)) {
    return value.flatMap(flattenJsonStrings)
  }

  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(flattenJsonStrings)
  }

  return []
}

export function isKnownToken(token: string, pack?: VerificationPack) {
  if (!pack) {
    return false
  }

  const normalized = normalizeToken(token)

  return Boolean(pack.tokenFrequency[normalized] || pack.glossary[normalized] || pack.knownWords?.has(normalized))
}

export function buildVerificationPack(rawText: string, sourceLabel: string) {
  const tokenFrequency: Record<string, number> = {}
  const bigramFrequency: Record<string, number> = {}
  const glossary: Record<string, string> = {}
  let flattened = rawText

  try {
    const parsed = JSON.parse(rawText) as unknown
    flattened = flattenJsonStrings(parsed).join('\n')

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value === 'string') {
          glossary[normalizeToken(key)] = value.trim()
        }
      }
    }
  } catch {
    flattened = rawText
  }

  const lines = flattened.split(/\r?\n/)

  for (const line of lines) {
    const pair = parseGlossaryLine(line)

    if (pair && CYRILLIC_REGEX.test(pair.right)) {
      glossary[normalizeToken(pair.left)] = pair.right
    }

    const tokens = tokenize(line)
    tokens.forEach((token, index) => {
      tokenFrequency[token] = (tokenFrequency[token] ?? 0) + 1

      if (index < tokens.length - 1) {
        const bigram = `${token} ${tokens[index + 1]}`
        bigramFrequency[bigram] = (bigramFrequency[bigram] ?? 0) + 1
      }
    })
  }

  const trigramIndex: Record<string, string[]> = {}

  for (const token of Object.keys(tokenFrequency)) {
    for (const trigram of buildTrigrams(token)) {
      trigramIndex[trigram] = trigramIndex[trigram] ?? []
      trigramIndex[trigram].push(token)
    }
  }

  return {
    sourceLabel,
    tokenFrequency,
    bigramFrequency,
    trigramIndex,
    glossary,
    totalTokens: Object.values(tokenFrequency).reduce((sum, value) => sum + value, 0),
    knownWords: new Set<string>([...Object.keys(tokenFrequency), ...Object.keys(glossary)]),
  } satisfies VerificationPack
}

export function mergeVerificationPacks(...packs: Array<VerificationPack | null | undefined>) {
  const tokenFrequency: Record<string, number> = {}
  const bigramFrequency: Record<string, number> = {}
  const trigramIndex: Record<string, string[]> = {}
  const glossary: Record<string, string> = {}
  const knownWords = new Set<string>()
  const labels: string[] = []

  for (const pack of packs) {
    if (!pack) {
      continue
    }

    labels.push(pack.sourceLabel)

    Object.entries(pack.tokenFrequency).forEach(([token, value]) => {
      tokenFrequency[token] = Math.max(tokenFrequency[token] ?? 0, value)
      knownWords.add(token)
    })

    Object.entries(pack.bigramFrequency).forEach(([bigram, value]) => {
      bigramFrequency[bigram] = Math.max(bigramFrequency[bigram] ?? 0, value)
    })

    Object.entries(pack.glossary).forEach(([token, value]) => {
      glossary[token] = value
      knownWords.add(token)
    })

    pack.knownWords?.forEach((token) => {
      knownWords.add(token)
    })

    Object.entries(pack.trigramIndex).forEach(([trigram, words]) => {
      const merged = new Set<string>(trigramIndex[trigram] ?? [])
      words.forEach((word) => merged.add(word))
      trigramIndex[trigram] = [...merged]
    })
  }

  return {
    sourceLabel: labels.join(' + ') || 'Verification pack',
    tokenFrequency,
    bigramFrequency,
    trigramIndex,
    glossary,
    totalTokens: Object.values(tokenFrequency).reduce((sum, value) => sum + value, 0),
    knownWords,
  } satisfies VerificationPack
}

export function getKnownWordRatio(text: string, pack?: VerificationPack) {
  if (!pack) {
    return 0
  }

  const tokens = tokenize(text)
  if (tokens.length === 0) {
    return 0
  }

  const known = tokens.filter((token) => isKnownToken(token, pack)).length
  return known / tokens.length
}

function jaroDistance(left: string, right: string) {
  if (left === right) {
    return 1
  }

  if (!left.length || !right.length) {
    return 0
  }

  const matchDistance = Math.floor(Math.max(left.length, right.length) / 2) - 1
  const leftMatches = new Array<boolean>(left.length).fill(false)
  const rightMatches = new Array<boolean>(right.length).fill(false)
  let matches = 0

  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    const start = Math.max(0, leftIndex - matchDistance)
    const end = Math.min(leftIndex + matchDistance + 1, right.length)

    for (let rightIndex = start; rightIndex < end; rightIndex += 1) {
      if (rightMatches[rightIndex] || left[leftIndex] !== right[rightIndex]) {
        continue
      }

      leftMatches[leftIndex] = true
      rightMatches[rightIndex] = true
      matches += 1
      break
    }
  }

  if (!matches) {
    return 0
  }

  let transpositions = 0
  let rightCursor = 0

  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    if (!leftMatches[leftIndex]) {
      continue
    }

    while (!rightMatches[rightCursor]) {
      rightCursor += 1
    }

    if (left[leftIndex] !== right[rightCursor]) {
      transpositions += 1
    }

    rightCursor += 1
  }

  return (matches / left.length + matches / right.length + (matches - transpositions / 2) / matches) / 3
}

function jaroWinkler(left: string, right: string) {
  const jaro = jaroDistance(left, right)
  let prefix = 0

  while (prefix < 4 && left[prefix] && left[prefix] === right[prefix]) {
    prefix += 1
  }

  return jaro + prefix * 0.1 * (1 - jaro)
}

function levenshteinDistance(left: string, right: string) {
  if (left === right) {
    return 0
  }

  if (!left.length) {
    return right.length
  }

  if (!right.length) {
    return left.length
  }

  const previous = new Array<number>(right.length + 1).fill(0)
  const current = new Array<number>(right.length + 1).fill(0)

  for (let index = 0; index <= right.length; index += 1) {
    previous[index] = index
  }

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    current[0] = leftIndex

    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitutionCost = left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1

      current[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        current[rightIndex - 1] + 1,
        previous[rightIndex - 1] + substitutionCost,
      )
    }

    for (let index = 0; index <= right.length; index += 1) {
      previous[index] = current[index]
    }
  }

  return previous[right.length]
}

interface CandidateMetrics {
  candidate: string
  score: number
  similarity: number
  editDistance: number
  editSimilarity: number
  frequencyScore: number
  contextScore: number
  shapeScore: number
}

function scoreCandidate(
  token: string,
  candidate: string,
  pack: VerificationPack,
  maxFrequency: number,
  context?: { prev?: string; next?: string },
) {
  const similarity = jaroWinkler(token, candidate)
  const editDistance = levenshteinDistance(token, candidate)
  const maxLength = Math.max(token.length, candidate.length, 1)
  const editSimilarity = 1 - editDistance / maxLength
  const frequencyScore = (pack.tokenFrequency[candidate] ?? 0) / maxFrequency
  let contextScore = 0
  let shapeScore = 0

  if (candidate.startsWith(token) || token.startsWith(candidate)) {
    shapeScore += 0.5
  }

  if (candidate[0] === token[0]) {
    shapeScore += 0.25
  }

  if (candidate.at(-1) === token.at(-1)) {
    shapeScore += 0.25
  }

  if (context?.prev && pack.bigramFrequency[`${context.prev} ${candidate}`]) {
    contextScore += 0.5
  }

  if (context?.next && pack.bigramFrequency[`${candidate} ${context.next}`]) {
    contextScore += 0.5
  }

  const score =
    similarity * 0.4 +
    editSimilarity * 0.25 +
    frequencyScore * 0.15 +
    contextScore * 0.1 +
    Math.min(shapeScore, 1) * 0.1

  return {
    candidate,
    score,
    similarity,
    editDistance,
    editSimilarity,
    frequencyScore,
    contextScore,
    shapeScore: Math.min(shapeScore, 1),
  } satisfies CandidateMetrics
}

function getAutoCorrectionPolicy(tokenLength: number) {
  const maxEditDistance = tokenLength <= 4 ? 1 : 2

  return {
    maxEditDistance,
    minScore: tokenLength <= 4 ? 0.74 : 0.67,
    minGap: tokenLength <= 4 ? 0.18 : 0.05,
    minSimilarity: tokenLength <= 4 ? 0.84 : 0.86,
    minEditSimilarity: tokenLength <= 4 ? 0.66 : 0.6,
    reviewScore: tokenLength <= 4 ? 0.7 : 0.7,
  }
}

function shouldAutoCorrect(best: CandidateMetrics, second: CandidateMetrics | undefined, tokenLength: number) {
  const policy = getAutoCorrectionPolicy(tokenLength)
  const scoreGap = best.score - (second?.score ?? 0)

  return (
    best.editDistance <= policy.maxEditDistance &&
    best.score >= policy.minScore &&
    scoreGap >= policy.minGap &&
    best.similarity >= policy.minSimilarity &&
    best.editSimilarity >= policy.minEditSimilarity
  )
}

function shouldFlagForReview(best: CandidateMetrics, tokenLength: number) {
  const policy = getAutoCorrectionPolicy(tokenLength)

  return best.score >= policy.reviewScore && best.editDistance <= policy.maxEditDistance + 1
}

function getCandidatePool(token: string, pack: VerificationPack) {
  const seen = new Set<string>()
  const overlaps = new Map<string, number>()

  for (const trigram of buildTrigrams(token)) {
    const words = pack.trigramIndex[trigram] ?? []

    for (const word of words) {
      if (Math.abs(word.length - token.length) > 2) {
        continue
      }

      overlaps.set(word, (overlaps.get(word) ?? 0) + 1)
      seen.add(word)
    }
  }

  if (!seen.size) {
    return [...(pack.knownWords ?? new Set<string>(Object.keys(pack.tokenFrequency)))]
      .filter((word) => Math.abs(word.length - token.length) <= 2)
      .sort((left, right) => {
        const leftLead = Number(left.startsWith(token[0] ?? '')) + Number(left.endsWith(token.at(-1) ?? ''))
        const rightLead = Number(right.startsWith(token[0] ?? '')) + Number(right.endsWith(token.at(-1) ?? ''))

        if (rightLead !== leftLead) {
          return rightLead - leftLead
        }

        return (pack.tokenFrequency[right] ?? 0) - (pack.tokenFrequency[left] ?? 0)
      })
      .slice(0, 500)
  }

  return [...seen]
    .sort((left, right) => {
      const overlapDelta = (overlaps.get(right) ?? 0) - (overlaps.get(left) ?? 0)

      if (overlapDelta !== 0) {
        return overlapDelta
      }

      return (pack.tokenFrequency[right] ?? 0) - (pack.tokenFrequency[left] ?? 0)
    })
    .slice(0, 500)
}

export function findSuggestions(token: string, pack: VerificationPack, context?: { prev?: string; next?: string }) {
  const normalized = normalizeToken(token)
  if (!normalized) {
    return []
  }

  const candidates = getCandidatePool(normalized, pack)
  const maxFrequency = Math.max(...Object.values(pack.tokenFrequency), 1)

  return candidates
    .filter((candidate) => candidate !== normalized)
    .map((candidate) => scoreCandidate(normalized, candidate, pack, maxFrequency, context))
    .map((metrics) => ({
      candidate: metrics.candidate,
      score: metrics.score,
      reason: `Jaro-Winkler ${(metrics.similarity * 100).toFixed(0)}%, edit ${(metrics.editSimilarity * 100).toFixed(0)}%, frequency ${(metrics.frequencyScore * 100).toFixed(0)}%`,
    }) satisfies Suggestion)
    .sort((left, right) => right.score - left.score)
    .slice(0, 7)
}

function matchCase(source: string, replacement: string) {
  if (source.toUpperCase() === source) {
    return replacement.toUpperCase()
  }

  if (source[0]?.toUpperCase() === source[0] && source.slice(1).toLowerCase() === source.slice(1)) {
    return replacement[0]?.toUpperCase() + replacement.slice(1)
  }

  return replacement
}

interface TokenMatch {
  raw: string
  normalized: string
  start: number
  end: number
}

function getTokenMatches(text: string) {
  const matches: TokenMatch[] = []

  for (const match of text.matchAll(TOKEN_REGEX)) {
    const raw = match[0]
    const start = match.index ?? 0
    matches.push({
      raw,
      normalized: normalizeToken(raw),
      start,
      end: start + raw.length,
    })
  }

  return matches
}

export function verifyText(text: string, pack?: VerificationPack) {
  if (!pack) {
    return {
      correctedText: text,
      notes: [] as string[],
    }
  }

  const tokens = getTokenMatches(text)
  if (!tokens.length) {
    return {
      correctedText: text,
      notes: [] as string[],
    }
  }

  let cursor = 0
  let correctedText = ''
  const notes: string[] = []

  tokens.forEach((token, index) => {
    correctedText += text.slice(cursor, token.start)
    cursor = token.end

    if (isKnownToken(token.normalized, pack) || token.normalized.length < 2) {
      correctedText += token.raw
      return
    }

    const suggestions = findSuggestions(token.normalized, pack, {
      prev: tokens[index - 1]?.normalized,
      next: tokens[index + 1]?.normalized,
    })

    const [best, second] = suggestions

    if (!best) {
      correctedText += token.raw
      return
    }

    const maxFrequency = Math.max(...Object.values(pack.tokenFrequency), 1)
    const bestMetrics = scoreCandidate(token.normalized, best.candidate, pack, maxFrequency, {
      prev: tokens[index - 1]?.normalized,
      next: tokens[index + 1]?.normalized,
    })
    const secondMetrics = second
      ? scoreCandidate(token.normalized, second.candidate, pack, maxFrequency, {
          prev: tokens[index - 1]?.normalized,
          next: tokens[index + 1]?.normalized,
        })
      : undefined

    if (shouldAutoCorrect(bestMetrics, secondMetrics, token.normalized.length)) {
      correctedText += matchCase(token.raw, best.candidate)
      notes.push(`Auto-correction: "${token.raw}" -> "${best.candidate}"`)
      return
    }

    if (shouldFlagForReview(bestMetrics, token.normalized.length)) {
      notes.push(`Check "${token.raw}": maybe "${best.candidate}"`)
    }

    correctedText += token.raw
  })

  correctedText += text.slice(cursor)

  return {
    correctedText,
    notes,
  }
}
