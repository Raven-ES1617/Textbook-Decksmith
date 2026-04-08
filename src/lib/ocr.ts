import { countParseableLines } from './parser.ts'
import {
  defaultOpenRouterOcrModel,
  type ImageVariant,
  type OcrRun,
  type OcrSettings,
  type OcrWord,
  type OpenRouterSettings,
  type SourceLanguage,
  type VerificationPack,
} from './models.ts'
import { parseOpenRouterErrorMessage } from './openRouterErrors.ts'
import { getKnownWordRatio } from './verification.ts'

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions'
const OCR_MAX_TOKENS = 1200
const MAX_ROUTER_FALLBACK_MODELS = 3
const OCR_FALLBACK_MODELS = ['google/gemma-3-12b-it:free', 'google/gemma-3-4b-it:free', 'openrouter/auto'] as const

interface OpenRouterChoice {
  message?: {
    content?: unknown
  }
}

interface OpenRouterOcrResponse {
  text: string
  requestedModel: string
  fallbackModels: string[]
  resolvedModel: string
}

function getLanguageHint(sourceLanguage: SourceLanguage) {
  if (sourceLanguage === 'de') {
    return 'German'
  }

  if (sourceLanguage === 'ru') {
    return 'Russian'
  }

  return 'English'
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

function stripMarkdownFences(text: string) {
  const trimmed = text.trim()
  const fenced = trimmed.match(/```(?:text)?\s*([\s\S]+?)\s*```/iu)
  return fenced?.[1]?.trim() ?? trimmed
}

function buildWords(text: string, confidence: number) {
  const rawWords = text.match(/[\p{L}\p{M}\p{Nd}][\p{L}\p{M}\p{Nd}'\u2019-]*/gu) ?? []

  return rawWords.map((word) => ({
    text: word,
    confidence,
  })) satisfies OcrWord[]
}

function clampScore(value: number) {
  return Math.max(0, Math.min(100, value))
}

function buildScore(text: string, knownWordRatio: number, parseableLines: number) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim())
  const badCharacters = (text.match(/[^ \n\r\t\p{L}\p{M}\p{Nd}:;,.!?"'()\-–—/]/gu) ?? []).length
  const badRatio = text.length ? badCharacters / text.length : 0
  const parseRatio = lines.length ? parseableLines / lines.length : 0
  const lengthScore = Math.min(1, text.trim().length / 900)

  return clampScore(knownWordRatio * 45 + parseRatio * 30 + lengthScore * 20 - badRatio * 100)
}

function dedupePreserveOrder(items: string[]) {
  const seen = new Set<string>()
  const result: string[] = []

  items.forEach((item) => {
    const normalized = item.toLocaleLowerCase()

    if (!normalized || seen.has(normalized)) {
      return
    }

    seen.add(normalized)
    result.push(item)
  })

  return result
}

function buildModelChain(selectedModel: string) {
  const primaryModel = selectedModel.trim() || defaultOpenRouterOcrModel

  return dedupePreserveOrder([primaryModel, defaultOpenRouterOcrModel, ...OCR_FALLBACK_MODELS]).slice(
    0,
    MAX_ROUTER_FALLBACK_MODELS + 1,
  )
}

async function transcribeVariant(
  variant: ImageVariant,
  settings: OpenRouterSettings,
  sourceLanguage: SourceLanguage,
): Promise<OpenRouterOcrResponse> {
  const modelChain = buildModelChain(settings.ocrModel)
  const [requestedModel, ...fallbackModels] = modelChain
  const response = await fetch(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.apiKey.trim()}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': settings.siteUrl.trim() || window.location.origin,
      'X-Title': settings.appName.trim() || 'Textbook Decksmith',
    },
    body: JSON.stringify({
      model: requestedModel,
      ...(fallbackModels.length ? { models: fallbackModels } : {}),
      temperature: 0,
      max_tokens: OCR_MAX_TOKENS,
      messages: [
        {
          role: 'system',
          content:
            'You are an OCR transcription engine. Return only the transcribed text from the image. Do not explain, summarize, translate, or wrap the output in markdown.',
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Read the textbook page image and transcribe the visible text as faithfully as possible. Preserve line breaks where they help readability. Expected source language: ${getLanguageHint(sourceLanguage)}.`,
            },
            {
              type: 'image_url',
              image_url: {
                url: variant.dataUrl,
              },
            },
          ],
        },
      ],
    }),
  })

  if (!response.ok) {
    throw new Error(await parseOpenRouterErrorMessage(response, modelChain))
  }

  const parsed = (await response.json()) as {
    choices?: OpenRouterChoice[]
    model?: string
  }
  const rawContent = extractMessageContent(parsed.choices?.[0]?.message?.content)
  const text = stripMarkdownFences(rawContent)

  if (!text.trim()) {
    throw new Error(
      `OpenRouter returned empty OCR text for ${variant.label}. OCR max_tokens: ${OCR_MAX_TOKENS}. OCR models tried: ${modelChain.join(' -> ')}.`,
    )
  }

  return {
    text: text.trim(),
    requestedModel,
    fallbackModels,
    resolvedModel: parsed.model ?? requestedModel,
  }
}

export async function recognizeVariants(
  variants: ImageVariant[],
  _ocrSettings: OcrSettings,
  openRouterSettings: OpenRouterSettings,
  sourceLanguage: SourceLanguage,
  pack: VerificationPack | undefined,
  onStatus: (status: string) => void,
) {
  if (!openRouterSettings.apiKey.trim()) {
    throw new Error('Add an OpenRouter API key before running OCR.')
  }

  const runs: OcrRun[] = []
  const failedVariants: string[] = []

  for (const [index, variant] of variants.entries()) {
    onStatus(`OpenRouter OCR ${index + 1}/${variants.length}: ${variant.label}`)

    try {
      const result = await transcribeVariant(variant, openRouterSettings, sourceLanguage)
      const parseableLines = countParseableLines(result.text)
      const knownWordRatio = getKnownWordRatio(result.text, pack)
      const score = buildScore(result.text, knownWordRatio, parseableLines)
      const confidence = score

      runs.push({
        id: `run-${variant.id}`,
        variantId: variant.id,
        label: variant.label,
        summary: variant.summary,
        dataUrl: variant.dataUrl,
        text: result.text,
        confidence,
        score,
        words: buildWords(result.text, confidence),
        parseableLines,
        knownWordRatio,
        notes: [
          `Resolved OCR model: ${result.resolvedModel}`,
          result.resolvedModel !== result.requestedModel ? `Requested OCR model: ${result.requestedModel}` : '',
          result.fallbackModels.length ? `Fallback OCR models: ${result.fallbackModels.join(' -> ')}` : '',
          `Estimated text quality: ${confidence.toFixed(0)} / 100`,
          `Parseable lines: ${parseableLines}`,
          pack ? `Dictionary coverage: ${(knownWordRatio * 100).toFixed(0)}%` : 'No verification pack loaded for ranking.',
        ].filter(Boolean),
      })
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'OpenRouter OCR failed.'
      failedVariants.push(`${variant.label}: ${message}`)

      if (index < variants.length - 1) {
        onStatus(`OCR variant failed for ${variant.label}. Trying the next preprocessed image...`)
      }
    }
  }

  runs.sort((left, right) => right.score - left.score)

  if (!runs.length) {
    const failureSummary = failedVariants.slice(0, 2).join(' | ')
    throw new Error(failureSummary || 'OpenRouter OCR failed for every preprocessing variant.')
  }

  if (failedVariants.length) {
    runs[0]?.notes.push(`${failedVariants.length} preprocessing variant(s) failed and were skipped.`)
  }

  return runs
}

export async function terminateOcrWorker() {
  return Promise.resolve()
}
