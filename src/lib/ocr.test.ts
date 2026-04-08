import { afterEach, describe, expect, it, vi } from 'vitest'
import { recognizeVariants } from './ocr.ts'
import type { ImageVariant, OpenRouterSettings } from './models.ts'

const baseVariant: ImageVariant = {
  id: 'balanced',
  label: 'Balanced',
  summary: 'Baseline preprocessing',
  dataUrl: 'data:image/png;base64,ZmFrZQ==',
  width: 1200,
  height: 800,
}

const openRouterSettings: OpenRouterSettings = {
  apiKey: 'sk-or-v1-test',
  model: 'qwen/qwen3-next-80b-a3b-instruct:free',
  ocrModel: 'qwen/qwen2.5-vl-32b-instruct',
  appName: 'Textbook Decksmith',
  siteUrl: 'http://localhost:5173',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('recognizeVariants', () => {
  it('sends OCR fallback models to OpenRouter and returns a successful run', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'google/gemma-3-27b-it:free',
        choices: [
          {
            message: {
              content: 'I am Andrew.',
            },
          },
        ],
      }),
    })

    vi.stubGlobal('fetch', fetchMock)

    const runs = await recognizeVariants(
      [baseVariant],
      { rotationDegrees: 0 },
      openRouterSettings,
      'en',
      undefined,
      vi.fn(),
    )

    expect(fetchMock).toHaveBeenCalledTimes(1)

    const request = fetchMock.mock.calls[0]?.[1] as RequestInit
    const body = JSON.parse(String(request.body)) as { model: string; models?: string[]; max_tokens?: number }

    expect(body.model).toBe('qwen/qwen2.5-vl-32b-instruct')
    expect(body.max_tokens).toBe(1200)
    expect(body.models).toEqual([
      'google/gemma-3-27b-it:free',
      'google/gemma-3-12b-it:free',
      'google/gemma-3-4b-it:free',
    ])
    expect(runs).toHaveLength(1)
    expect(runs[0]?.notes.some((note) => note.includes('Fallback OCR models'))).toBe(true)
  })

  it('surfaces provider metadata when all OCR variants fail', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      json: async () => ({
        error: {
          message: 'Provider returned error',
          metadata: {
            provider_name: 'OpenAI',
            raw: {
              message: 'Upstream image inference failed',
            },
          },
        },
      }),
    })

    vi.stubGlobal('fetch', fetchMock)

    await expect(
      recognizeVariants([baseVariant], { rotationDegrees: 0 }, openRouterSettings, 'en', undefined, vi.fn()),
    ).rejects.toThrow(/Upstream image inference failed/u)

    await expect(
      recognizeVariants([baseVariant], { rotationDegrees: 0 }, openRouterSettings, 'en', undefined, vi.fn()),
    ).rejects.toThrow(/Models tried/u)
  })
})
