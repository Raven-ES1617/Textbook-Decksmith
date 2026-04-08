import { franc } from 'franc-min'
import {
  defaultOpenRouterCardModel,
  type OpenRouterSettings,
  type SourceLanguage,
  type WordCandidate,
} from './models.ts'
import { isNetworkFetchError, parseOpenRouterErrorMessage } from './openRouterErrors.ts'

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions'
const FREE_MODEL_MAX_TOKENS = 1400
const FREE_MODEL_MIN_TOKENS = 550
const PAID_MODEL_MAX_TOKENS = 2200
const PAID_MODEL_MIN_TOKENS = 800
const FREE_BATCH_SIZE = 10
const PAID_BATCH_SIZE = 20
const PAGE_TEXT_LIMIT = 2400
const REQUEST_TIMEOUT_MS = 450_000
const MAX_ROUTER_FALLBACK_MODELS = 3
const JSON_REPAIR_MAX_TOKENS = 1200
const MODEL_FALLBACKS = [
  'qwen/qwen3-next-80b-a3b-instruct:free',
  'openai/gpt-oss-120b:free',
  'deepseek/deepseek-r1-distill-qwen-32b:free',
  'openrouter/auto',
] as const

export interface EnrichmentPayload {
  sourceLanguage: SourceLanguage
  pageText: string
  words: Array<Pick<WordCandidate, 'id' | 'word' | 'context' | 'replacementChoice'>>
  settings: OpenRouterSettings
}

export interface EnrichmentResultItem {
  id: string
  definition: string
  context: string
  translationRu: string
  translationVariants: string[]
}

export interface EnrichmentResult {
  pageContext: string
  items: EnrichmentResultItem[]
}

export interface EnrichmentProgressMessage {
  status: string
  progress: number
  detail?: string
}

interface BatchFailure {
  batchIndex: number
  message: string
}

interface OpenRouterMessage {
  role: 'system' | 'user'
  content: string
}

interface RawResponseItem {
  id?: unknown
  word?: unknown
  definition?: unknown
  context?: unknown
  translationRu?: unknown
  translationVariants?: unknown
}

interface ParsedEnrichmentResponse {
  pageContext?: unknown
  items?: unknown
}

interface OpenRouterResponse {
  choices?: Array<{
    message?: {
      content?: unknown
    }
  }>
}

interface LanguageValidationItem {
  id: string
  word: string
  definition: string
  context: string
}

interface ValidationIssue {
  id: string
  word: string
  reasons: string[]
}

interface ValidatedBatchResult extends EnrichmentResult {
  issues: ValidationIssue[]
}

const ENGLISH_MARKERS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'body',
  'by',
  'composed',
  'complex',
  'consists',
  'example',
  'for',
  'from',
  'human',
  'in',
  'is',
  'many',
  'movement',
  'of',
  'on',
  'or',
  'part',
  'parts',
  'sentence',
  'system',
  'that',
  'the',
  'this',
  'to',
  'used',
  'with',
  'working',
])

const GERMAN_MARKERS = new Set([
  'als',
  'auch',
  'aus',
  'beispiel',
  'bei',
  'bestehen',
  'besteht',
  'bewegung',
  'bewegungssystem',
  'das',
  'dem',
  'den',
  'der',
  'des',
  'die',
  'ein',
  'eine',
  'einem',
  'einer',
  'eines',
  'f\u00fcr',
  'gesamtheit',
  'im',
  'in',
  'ist',
  'k\u00f6rper',
  'mensch',
  'mit',
  'nicht',
  'satz',
  'sich',
  'teil',
  'teile',
  'und',
  'von',
  'zusammen',
  'zu',
])

const RUSSIAN_MARKERS = new Set([
  'и',
  'в',
  'во',
  'не',
  'на',
  'с',
  'со',
  'из',
  'к',
  'что',
  'это',
  'как',
  'для',
  'по',
  'при',
  'или',
])

const EFFECTIVE_RUSSIAN_MARKERS = new Set([
  ...RUSSIAN_MARKERS,
  '\u0438',
  '\u0432',
  '\u0432\u043e',
  '\u043d\u0435',
  '\u043d\u0430',
  '\u0441',
  '\u0441\u043e',
  '\u0438\u0437',
  '\u043a',
  '\u0447\u0442\u043e',
  '\u044d\u0442\u043e',
  '\u043a\u0430\u043a',
  '\u0434\u043b\u044f',
  '\u043f\u043e',
  '\u043f\u0440\u0438',
  '\u0438\u043b\u0438',
  '\u043f\u0440\u0438\u043c\u0435\u0440',
  '\u0441\u0438\u0441\u0442\u0435\u043c\u0430',
  '\u0447\u0430\u0441\u0442\u044c',
])

const ENGLISH_SUFFIXES = [
  'able',
  'al',
  'ally',
  'ary',
  'ed',
  'ful',
  'ible',
  'ical',
  'ing',
  'ive',
  'less',
  'ly',
  'ment',
  'ness',
  'ory',
  'ous',
  'ship',
  'tion',
] as const

const GERMAN_SUFFIXES = [
  'bar',
  'chen',
  'eit',
  'erei',
  'heit',
  'ich',
  'ig',
  'isch',
  'ische',
  'ischen',
  'ischer',
  'isches',
  'keit',
  'lein',
  'lich',
  'schaft',
  'tum',
  'ung',
  'weise',
] as const

function getFrancLanguageCode(sourceLanguage: SourceLanguage) {
  if (sourceLanguage === 'de') {
    return 'deu'
  }

  if (sourceLanguage === 'ru') {
    return 'rus'
  }

  return 'eng'
}

function getLanguageLabel(sourceLanguage: SourceLanguage) {
  if (sourceLanguage === 'de') {
    return 'German'
  }

  if (sourceLanguage === 'ru') {
    return 'Russian'
  }

  return 'English'
}

function getMaxTokens(model: string, wordCount: number) {
  const normalizedModel = model.trim().toLocaleLowerCase()
  const isFreeRoute = normalizedModel.includes(':free') || normalizedModel === 'openrouter/free'
  const minTokens = isFreeRoute ? FREE_MODEL_MIN_TOKENS : PAID_MODEL_MIN_TOKENS
  const maxTokens = isFreeRoute ? FREE_MODEL_MAX_TOKENS : PAID_MODEL_MAX_TOKENS
  const estimatedTokens = wordCount * 140

  return Math.min(maxTokens, Math.max(minTokens, estimatedTokens))
}

function getBatchSize(model: string) {
  const normalizedModel = model.trim().toLocaleLowerCase()
  return normalizedModel.includes(':free') || normalizedModel === 'openrouter/free' ? FREE_BATCH_SIZE : PAID_BATCH_SIZE
}

function getSurfaceWord(word: Pick<WordCandidate, 'word' | 'replacementChoice'>) {
  return word.replacementChoice.trim() || word.word
}

function cleanText(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function tokenizeLanguageWords(text: string) {
  return text.toLocaleLowerCase().match(/\p{L}+/gu) ?? []
}

function detectLanguageWithFranc(text: string) {
  const compact = cleanText(text).replace(/\s+/gu, ' ')
  const tokens = tokenizeLanguageWords(compact)

  if (compact.length < 10 || (tokens.length < 2 && compact.length < 18)) {
    return null
  }

  const detected = franc(compact, {
    minLength: 10,
    only: ['eng', 'deu', 'rus'],
  })

  return detected === 'und' ? null : detected
}

function countSuffixMatches(tokens: string[], suffixes: readonly string[]) {
  return tokens.reduce((sum, token) => {
    if (token.length < 4) {
      return sum
    }

    return sum + (suffixes.some((suffix) => token.endsWith(suffix)) ? 1 : 0)
  }, 0)
}

function getLanguageSignalScore(text: string, targetLanguage: SourceLanguage) {
  const tokens = tokenizeLanguageWords(text)
  const markerSet =
    targetLanguage === 'de'
      ? GERMAN_MARKERS
      : targetLanguage === 'ru'
        ? EFFECTIVE_RUSSIAN_MARKERS
        : ENGLISH_MARKERS
  const markerMatches = tokens.reduce((sum, token) => sum + (markerSet.has(token) ? 1 : 0), 0)

  if (targetLanguage === 'de') {
    const umlautMatches = (text.match(/[\u00e4\u00f6\u00fc\u00df]/giu) ?? []).length
    const suffixMatches = countSuffixMatches(tokens, GERMAN_SUFFIXES)
    return markerMatches * 3 + umlautMatches * 3 + suffixMatches * 2
  }

  if (targetLanguage === 'ru') {
    const cyrillicMatches = (text.match(/[\u0400-\u04ff]/gu) ?? []).length
    return markerMatches * 3 + cyrillicMatches * 2
  }

  const suffixMatches = countSuffixMatches(tokens, ENGLISH_SUFFIXES)
  return markerMatches * 3 + suffixMatches * 2
}

function hasLanguageMismatch(text: string, sourceLanguage: SourceLanguage) {
  const normalized = cleanText(text)

  if (!normalized) {
    return false
  }

  const detectedLanguage = detectLanguageWithFranc(normalized)
  const expectedFrancCode = getFrancLanguageCode(sourceLanguage)

  if (detectedLanguage && detectedLanguage !== expectedFrancCode) {
    return true
  }

  const expectedScore = getLanguageSignalScore(normalized, sourceLanguage)
  const otherLanguages = (['en', 'de', 'ru'] as const).filter((language) => language !== sourceLanguage)
  const oppositeScore = Math.max(...otherLanguages.map((language) => getLanguageSignalScore(normalized, language)), 0)

  if (expectedScore === 0 && oppositeScore === 0) {
    return false
  }

  return oppositeScore >= 2 && oppositeScore > expectedScore
}

export function findLanguageMismatches(sourceLanguage: SourceLanguage, items: LanguageValidationItem[]) {
  return items
    .filter((item) => hasLanguageMismatch(item.definition, sourceLanguage) || hasLanguageMismatch(item.context, sourceLanguage))
    .map((item) => item.word || item.id)
}

function normalizeVariants(value: unknown, fallback: string) {
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,;\n]\s*/u)
      : []

  const normalized = values
    .map((entry) => cleanText(entry))
    .filter(Boolean)

  if (fallback && !normalized.includes(fallback)) {
    normalized.unshift(fallback)
  }

  return [...new Set(normalized)].slice(0, 5)
}

function dedupePreserveOrder(items: string[]) {
  const seen = new Set<string>()
  const result: string[] = []

  items.forEach((item) => {
    const normalized = item.trim().toLocaleLowerCase()

    if (!normalized || seen.has(normalized)) {
      return
    }

    seen.add(normalized)
    result.push(item.trim())
  })

  return result
}

function buildModelChain(selectedModel: string) {
  const normalizedModel = selectedModel.trim()
  const primaryModel =
    !normalizedModel || normalizedModel === 'openrouter/free' ? defaultOpenRouterCardModel : normalizedModel
  return dedupePreserveOrder([primaryModel, ...MODEL_FALLBACKS]).slice(0, MAX_ROUTER_FALLBACK_MODELS + 1)
}

function chunkWords<T>(items: T[], chunkSize: number) {
  const chunks: T[][] = []

  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize))
  }

  return chunks
}

function buildMessages(payload: EnrichmentPayload, pageContextHint: string, strictLanguage = false): OpenRouterMessage[] {
  const sourceLabel = getLanguageLabel(payload.sourceLanguage)
  const disallowedLabels = ['English', 'German', 'Russian'].filter((label) => label !== sourceLabel).join(' or ')
  const requestedWords = payload.words.map((word) => ({
    id: word.id,
    word: getSurfaceWord(word),
    sourceSentence: word.context,
  }))

  const systemPrompt = [
    'You create flashcard content for language learners.',
    'Return valid JSON only.',
    `Write definition and context in ${sourceLabel}.`,
    strictLanguage
      ? `This is mandatory: definition and context must be ${sourceLabel} only. Do not use ${disallowedLabels} in these two fields.`
      : '',
    'Write Russian translations in Russian.',
    'Keep every field concise and useful for a Quizlet card.',
    'The context sentence must be new, natural, and use the target word exactly once.',
  ]
    .filter(Boolean)
    .join(' ')

  const userPrompt = [
    `Source language: ${sourceLabel}.`,
    'Return exactly this JSON shape:',
    '{"pageContext":"short page summary","items":[{"id":"...","word":"...","definition":"...","context":"...","translationRu":"...","translationVariants":["..."]}]}',
    'Rules:',
    '- definition: short dictionary-style explanation in the source language.',
    '- context: fresh example sentence in the source language.',
    strictLanguage
      ? `- CRITICAL: both definition and context must be written in ${sourceLabel}. Do not use ${disallowedLabels} there. If you answer in the wrong language, the result is invalid.`
      : '',
    '- translationRu: best Russian translation for this sense.',
    '- translationVariants: 2 to 4 short Russian options.',
    '- Preserve ids exactly.',
    pageContextHint ? `Existing page summary: ${pageContextHint}` : '',
    `Page excerpt:\n${payload.pageText.slice(0, PAGE_TEXT_LIMIT)}`,
    `Selected words:\n${JSON.stringify(requestedWords)}`,
  ]
    .filter(Boolean)
    .join('\n\n')

  return [
    {
      role: 'system',
      content: systemPrompt,
    },
    {
      role: 'user',
      content: userPrompt,
    },
  ]
}

function buildJsonSchemaBody(payload: EnrichmentPayload, pageContextHint: string, strictLanguage = false) {
  const modelChain = buildModelChain(payload.settings.model)
  const [model, ...fallbackModels] = modelChain

  return {
    model,
    ...(fallbackModels.length ? { models: fallbackModels } : {}),
    temperature: 0.2,
    max_tokens: getMaxTokens(model, payload.words.length),
    messages: buildMessages(payload, pageContextHint, strictLanguage),
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'decksmith_enrichment',
        strict: true,
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['pageContext', 'items'],
          properties: {
            pageContext: {
              type: 'string',
            },
            items: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['id', 'word', 'definition', 'context', 'translationRu', 'translationVariants'],
                properties: {
                  id: { type: 'string' },
                  word: { type: 'string' },
                  definition: { type: 'string' },
                  context: { type: 'string' },
                  translationRu: { type: 'string' },
                  translationVariants: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
  }
}

function buildJsonPromptBody(payload: EnrichmentPayload, pageContextHint: string, strictLanguage = false) {
  const modelChain = buildModelChain(payload.settings.model)
  const [model, ...fallbackModels] = modelChain

  return {
    model,
    ...(fallbackModels.length ? { models: fallbackModels } : {}),
    temperature: 0.2,
    max_tokens: getMaxTokens(model, payload.words.length),
    messages: buildMessages(payload, pageContextHint, strictLanguage),
  }
}

function buildJsonRepairBody(payload: EnrichmentPayload, rawContent: string) {
  const modelChain = buildModelChain(payload.settings.model)
  const [model, ...fallbackModels] = modelChain

  return {
    model,
    ...(fallbackModels.length ? { models: fallbackModels } : {}),
    temperature: 0,
    max_tokens: JSON_REPAIR_MAX_TOKENS,
    messages: [
      {
        role: 'system',
        content: 'Repair malformed JSON. Return valid JSON only. Do not add commentary. Preserve the original values whenever possible.',
      },
      {
        role: 'user',
        content: [
          'The following model response should match this JSON shape exactly:',
          '{"pageContext":"short page summary","items":[{"id":"...","word":"...","definition":"...","context":"...","translationRu":"...","translationVariants":["..."]}]}',
          'Repair syntax errors only. Keep the content unchanged unless necessary to produce valid JSON.',
          rawContent,
        ].join('\n\n'),
      },
    ] satisfies OpenRouterMessage[],
  }
}

function extractMessageContent(content: unknown) {
  if (typeof content === 'string') {
    return content
  }

  if (Array.isArray(content)) {
    return content
      .map((entry) => {
        if (typeof entry === 'string') {
          return entry
        }

        if (entry && typeof entry === 'object' && 'text' in entry) {
          return String((entry as { text?: unknown }).text ?? '')
        }

        return ''
      })
      .join('')
  }

  return ''
}

export function extractJsonBlock(rawText: string) {
  const trimmed = rawText.trim()
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]+?)\s*```/iu)

  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim()
  }

  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')

  if (start >= 0 && end > start) {
    return trimmed.slice(start, end + 1)
  }

  return trimmed
}

function repairJsonText(rawText: string) {
  return extractJsonBlock(rawText)
    .replace(/[“”]/gu, '"')
    .replace(/[‘’]/gu, "'")
    .replace(/,\s*([}\]])/gu, '$1')
    .replace(/\}\s*\{/gu, '},{')
    .replace(/\]\s*\[/gu, '],[')
}

export function parseEnrichmentResponse(rawText: string) {
  const jsonBlock = extractJsonBlock(rawText)

  try {
    return JSON.parse(jsonBlock) as ParsedEnrichmentResponse
  } catch (firstError) {
    const repaired = repairJsonText(jsonBlock)

    if (repaired !== jsonBlock) {
      return JSON.parse(repaired) as ParsedEnrichmentResponse
    }

    throw firstError
  }
}

function shouldFallbackToPromptOnly(errorMessage: string) {
  const normalized = errorMessage.toLocaleLowerCase()
  return (
    normalized.includes('response_format') ||
    normalized.includes('json_schema') ||
    normalized.includes('unsupported') ||
    normalized.includes('not supported') ||
    normalized.includes('empty response') ||
    normalized.includes('language mismatch') ||
    normalized.includes('expected') ||
    normalized.includes('json at position') ||
    isNetworkFetchError(errorMessage)
  )
}

function isJsonParseError(error: unknown) {
  return (
    error instanceof SyntaxError ||
    (error instanceof Error &&
      (error.message.toLocaleLowerCase().includes('json at position') ||
        error.message.toLocaleLowerCase().includes("expected ','") ||
        error.message.toLocaleLowerCase().includes('unexpected token')))
  )
}

async function fetchOpenRouter(settings: OpenRouterSettings, body: Record<string, unknown>, modelChain: string[]) {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${settings.apiKey.trim()}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': settings.siteUrl.trim() || window.location.origin,
        'X-Title': settings.appName.trim() || 'Textbook Decksmith',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(await parseOpenRouterErrorMessage(response, modelChain))
    }

    return response
  } catch (caught) {
    if (caught instanceof Error && caught.name === 'AbortError') {
      throw new Error(`OpenRouter request timed out after ${Math.round(REQUEST_TIMEOUT_MS / 1000)} seconds.`)
    }

    if (caught instanceof Error && isNetworkFetchError(caught.message)) {
      throw new Error(
        'Failed to fetch from OpenRouter. The browser request was blocked or dropped before the API returned a response. This is usually caused by a privacy extension, VPN/proxy filtering, or an oversized free-model request.',
      )
    }

    throw caught
  } finally {
    window.clearTimeout(timeoutId)
  }
}

async function parseOpenRouterContent(response: Response, modelChain: string[]) {
  const parsed = (await response.json()) as OpenRouterResponse
  const rawContent = extractMessageContent(parsed.choices?.[0]?.message?.content)

  if (!rawContent.trim()) {
    throw new Error(`OpenRouter returned an empty response. Models tried: ${modelChain.join(' -> ')}.`)
  }

  return rawContent
}

async function repairMalformedJson(
  payload: EnrichmentPayload,
  rawContent: string,
  settings: OpenRouterSettings,
) {
  const repairBody = buildJsonRepairBody(payload, rawContent)
  const repairModelChain = buildModelChain(String(repairBody.model ?? payload.settings.model ?? defaultOpenRouterCardModel))
  const repairResponse = await fetchOpenRouter(settings, repairBody, repairModelChain)
  const repairedRawContent = await parseOpenRouterContent(repairResponse, repairModelChain)

  return parseEnrichmentResponse(repairedRawContent)
}

function validateBatchItems(payload: EnrichmentPayload, items: EnrichmentResultItem[]) {
  return items.reduce<ValidationIssue[]>((issues, item) => {
    const sourceWord = payload.words.find((word) => word.id === item.id)
    const word = sourceWord ? getSurfaceWord(sourceWord) : item.id
    const reasons: string[] = []

    if (!item.definition.trim()) {
      reasons.push('definition missing')
    }

    if (!item.context.trim()) {
      reasons.push('context missing')
    }

    if (!item.translationRu.trim()) {
      reasons.push('translation missing')
    }

    if (hasLanguageMismatch(item.definition, payload.sourceLanguage) || hasLanguageMismatch(item.context, payload.sourceLanguage)) {
      reasons.push(`definition/context must be ${getLanguageLabel(payload.sourceLanguage)}`)
    }

    if (reasons.length) {
      issues.push({
        id: item.id,
        word,
        reasons,
      })
    }

    return issues
  }, [])
}

async function runOpenRouterRequest(
  payload: EnrichmentPayload,
  body: Record<string, unknown>,
  settings: OpenRouterSettings,
): Promise<ValidatedBatchResult> {
  const selectedModel = String(body.model ?? payload.settings.model ?? defaultOpenRouterCardModel)
  const modelChain = buildModelChain(selectedModel)
  const response = await fetchOpenRouter(settings, body, modelChain)
  const rawContent = await parseOpenRouterContent(response, modelChain)

  let parsedContent: ParsedEnrichmentResponse

  try {
    parsedContent = parseEnrichmentResponse(rawContent)
  } catch (caught) {
    if (!isJsonParseError(caught)) {
      throw caught
    }

    parsedContent = await repairMalformedJson(payload, rawContent, settings)
  }

  const rawItems = Array.isArray(parsedContent.items) ? (parsedContent.items as RawResponseItem[]) : []
  const itemById = new Map<string, RawResponseItem>()
  const itemByWord = new Map<string, RawResponseItem>()

  rawItems.forEach((item) => {
    const itemId = cleanText(item.id)
    const itemWord = cleanText(item.word).toLocaleLowerCase()

    if (itemId) {
      itemById.set(itemId, item)
    }

    if (itemWord) {
      itemByWord.set(itemWord, item)
    }
  })

  const items = payload.words.map((word) => {
    const surface = getSurfaceWord(word)
    const rawItem = itemById.get(word.id) ?? itemByWord.get(surface.toLocaleLowerCase())
    const translationRu = cleanText(rawItem?.translationRu)
    const translationVariants = normalizeVariants(rawItem?.translationVariants, translationRu)

    return {
      id: word.id,
      definition: cleanText(rawItem?.definition),
      context: cleanText(rawItem?.context),
      translationRu,
      translationVariants,
    } satisfies EnrichmentResultItem
  })

  const issues = validateBatchItems(payload, items)
  const issueIds = new Set(issues.map((issue) => issue.id))

  return {
    pageContext: cleanText(parsedContent.pageContext),
    items: items.filter((item) => !issueIds.has(item.id)),
    issues,
  } satisfies ValidatedBatchResult
}

export async function enrichWordsViaOpenRouter(
  payload: EnrichmentPayload,
  onProgress?: (message: EnrichmentProgressMessage) => void,
) {
  if (!payload.settings.apiKey.trim()) {
    throw new Error('Add an OpenRouter API key before generating definitions and translations.')
  }

  const modelLabel =
    !payload.settings.model.trim() || payload.settings.model.trim() === 'openrouter/free'
      ? defaultOpenRouterCardModel
      : payload.settings.model.trim()
  const batchSize = getBatchSize(modelLabel)
  const wordBatches = chunkWords(payload.words, batchSize)
  const results: EnrichmentResultItem[] = []
  let pageContext = ''
  const failedBatches: BatchFailure[] = []

  onProgress?.({
    status: 'Preparing OpenRouter requests...',
    progress: 4,
    detail: `Selected ${payload.words.length} word(s). The app will send ${wordBatches.length} batch request(s) with up to ${batchSize} words each using ${modelLabel}.`,
  })

  for (const [index, batch] of wordBatches.entries()) {
    const batchPayload: EnrichmentPayload = {
      ...payload,
      words: batch,
    }
    const batchLabel = `batch ${index + 1}/${wordBatches.length}`
    const acceptBatchResult = (result: ValidatedBatchResult) => {
      if (!pageContext && result.pageContext) {
        pageContext = result.pageContext
      }

      results.push(...result.items)
    }

    onProgress?.({
      status: `Sending structured OpenRouter request for ${batchLabel}...`,
      progress: Math.max(8, Math.round(((index + 0.2) / wordBatches.length) * 100)),
      detail: `Using ${modelLabel} for ${batch.length} selected word(s) in ${batchLabel}.`,
    })

    try {
      const result = await runOpenRouterRequest(
        batchPayload,
        buildJsonSchemaBody(batchPayload, pageContext, true),
        payload.settings,
      )

      acceptBatchResult(result)

      const invalidWords = batchPayload.words.filter((word) => result.issues.some((issue) => issue.id === word.id))

      if (!invalidWords.length) {
        onProgress?.({
          status: `Finished ${batchLabel}.`,
          progress: Math.max(12, Math.round(((index + 1) / wordBatches.length) * 100)),
          detail: `Definitions, context sentences, and translations are ready for ${results.length}/${payload.words.length} word(s).`,
        })

        continue
      }

      onProgress?.({
        status: `Retrying invalid items from ${batchLabel}...`,
        progress: Math.max(16, Math.round(((index + 0.55) / wordBatches.length) * 100)),
        detail: `The first response left ${invalidWords.length} word(s) incomplete or in the wrong language, so the app is retrying only those entries.`,
      })

      try {
        const retryPayload: EnrichmentPayload = {
          ...payload,
          words: invalidWords,
        }
        const retryResult = await runOpenRouterRequest(
          retryPayload,
          buildJsonPromptBody(retryPayload, pageContext, true),
          payload.settings,
        )

        acceptBatchResult(retryResult)

        if (retryResult.issues.length) {
          failedBatches.push({
            batchIndex: index,
            message: `Could not validate ${retryResult.issues
              .slice(0, 3)
              .map((issue) => `${issue.word} (${issue.reasons.join(', ')})`)
              .join('; ')}.`,
          })
        }
      } catch (retryCaught) {
        const retryMessage = retryCaught instanceof Error ? retryCaught.message : 'OpenRouter enrichment failed.'
        failedBatches.push({
          batchIndex: index,
          message: retryMessage,
        })
        onProgress?.({
          status: `Skipped invalid items from ${batchLabel} after repeated provider errors.`,
          progress: Math.max(12, Math.round(((index + 1) / wordBatches.length) * 100)),
          detail: retryMessage,
        })
        continue
      }

      onProgress?.({
        status: `Finished ${batchLabel}.`,
        progress: Math.max(12, Math.round(((index + 1) / wordBatches.length) * 100)),
        detail: `Definitions, context sentences, and translations are ready for ${results.length}/${payload.words.length} word(s).`,
      })

      continue
    } catch (caught) {
      const errorMessage = caught instanceof Error ? caught.message : 'OpenRouter enrichment failed.'

      if (!shouldFallbackToPromptOnly(errorMessage)) {
        throw caught
      }

      onProgress?.({
        status: `Retrying ${batchLabel} with a stricter OpenRouter request...`,
        progress: Math.max(16, Math.round(((index + 0.55) / wordBatches.length) * 100)),
        detail: 'The first request failed, so the app is retrying without strict schema enforcement and with stricter language instructions.',
      })

      try {
        const result = await runOpenRouterRequest(
          batchPayload,
          buildJsonPromptBody(batchPayload, pageContext, true),
          payload.settings,
        )

        acceptBatchResult(result)

        if (result.issues.length) {
          failedBatches.push({
            batchIndex: index,
            message: `Could not validate ${result.issues
              .slice(0, 3)
              .map((issue) => `${issue.word} (${issue.reasons.join(', ')})`)
              .join('; ')}.`,
          })
        }

        onProgress?.({
          status: `Finished ${batchLabel}.`,
          progress: Math.max(12, Math.round(((index + 1) / wordBatches.length) * 100)),
          detail: `Definitions, context sentences, and translations are ready for ${results.length}/${payload.words.length} word(s).`,
        })
      } catch (retryCaught) {
        const retryMessage = retryCaught instanceof Error ? retryCaught.message : 'OpenRouter enrichment failed.'
        failedBatches.push({
          batchIndex: index,
          message: retryMessage,
        })
        onProgress?.({
          status: `Skipped ${batchLabel} after repeated provider errors.`,
          progress: Math.max(12, Math.round(((index + 1) / wordBatches.length) * 100)),
          detail: retryMessage,
        })
      }
    }
  }

  if (!results.length && failedBatches.length) {
    throw new Error(failedBatches.slice(0, 2).map((item) => item.message).join(' | '))
  }

  onProgress?.({
    status: failedBatches.length
      ? 'OpenRouter finished with partial results.'
      : 'OpenRouter response received.',
    progress: 100,
    detail: failedBatches.length
      ? `Generated ${results.length} word card(s). ${failedBatches.length} batch(es) were skipped because the provider returned empty, malformed, or invalid-language responses.`
      : `Definitions, context sentences, and translations are ready for ${results.length} word(s).`,
  })

  return {
    pageContext,
    items: results,
  } satisfies EnrichmentResult
}
