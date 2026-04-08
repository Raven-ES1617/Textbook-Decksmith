import { describe, expect, it } from 'vitest'
import { parseOpenRouterErrorMessage } from './openRouterErrors.ts'

describe('parseOpenRouterErrorMessage', () => {
  it('formats OpenRouter free daily limit errors without raw numeric noise', async () => {
    const response = new Response(
      JSON.stringify({
        error: {
          message: 'Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000 free model requests per day.',
          metadata: {
            limit: 50,
            remaining: 0,
            reset: 1775606400000,
          },
        },
      }),
      {
        status: 429,
        statusText: 'Too Many Requests',
        headers: {
          'Content-Type': 'application/json',
        },
      },
    )

    const message = await parseOpenRouterErrorMessage(response, [
      'openrouter/free',
      'qwen/qwen3-next-80b-a3b-instruct:free',
      'openai/gpt-oss-120b:free',
      'deepseek/deepseek-r1-distill-qwen-32b:free',
    ])

    expect(message).toContain('OpenRouter free daily model limit reached.')
    expect(message).toContain('Remaining free requests today: 0/50.')
    expect(message).toContain('Use a paid model on the cards page or wait for the daily reset.')
    expect(message).not.toContain('1775606400000')
  })
})
