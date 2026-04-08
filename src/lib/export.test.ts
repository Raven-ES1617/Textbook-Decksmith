import { describe, expect, it } from 'vitest'
import { buildQuizletDefinition, buildQuizletTsv, QUIZLET_CARD_SEPARATOR } from './export.ts'

describe('quizlet export helpers', () => {
  it('builds a multiline definition cell with CRLF block separators', () => {
    const text = buildQuizletDefinition({
      id: '1',
      term: 'freundlich',
      definition: 'friendly and kind',
      context: 'She is a friendly person.',
      translationRu: '\u0434\u0440\u0443\u0436\u0435\u043b\u044e\u0431\u043d\u044b\u0439',
      translationVariants: ['\u043f\u0440\u0438\u0432\u0435\u0442\u043b\u0438\u0432\u044b\u0439', '\u0434\u043e\u0431\u0440\u044b\u0439'],
      confidence: 98,
      notes: [],
    })

    expect(text).toBe(
      'friendly and kind\r\n\r\nShe is a friendly person.\r\n\r\n\u0434\u0440\u0443\u0436\u0435\u043b\u044e\u0431\u043d\u044b\u0439, \u0432\u0430\u0440\u0438\u0430\u043d\u0442\u044b: \u043f\u0440\u0438\u0432\u0435\u0442\u043b\u0438\u0432\u044b\u0439, \u0434\u043e\u0431\u0440\u044b\u0439',
    )
  })

  it('builds quizlet import text with tab between columns and semicolon between cards', () => {
    const payload = buildQuizletTsv([
      {
        id: '1',
        term: 'ruhig',
        definition: 'calm',
        context: 'The room is ruhig.',
        translationRu: '\u0441\u043f\u043e\u043a\u043e\u0439\u043d\u044b\u0439',
        translationVariants: ['\u0442\u0438\u0445\u0438\u0439'],
        confidence: 95,
        notes: [],
      },
    ])

    expect(payload).toBe(
      `ruhig\tcalm\r\n\r\nThe room is ruhig.\r\n\r\n\u0441\u043f\u043e\u043a\u043e\u0439\u043d\u044b\u0439, \u0432\u0430\u0440\u0438\u0430\u043d\u0442\u044b: \u0442\u0438\u0445\u0438\u0439${QUIZLET_CARD_SEPARATOR}`,
    )
  })

  it('sanitizes semicolons inside exported content so they do not split cards', () => {
    const payload = buildQuizletTsv([
      {
        id: '1',
        term: 'Teil',
        definition: 'ein Teil; ein Abschnitt',
        context: 'Das System; bleibt stabil.',
        translationRu: '\u0447\u0430\u0441\u0442\u044c',
        translationVariants: ['\u0444\u0440\u0430\u0433\u043c\u0435\u043d\u0442'],
        confidence: 95,
        notes: [],
      },
    ])

    expect(payload).not.toContain('ein Teil; ein Abschnitt')
    expect(payload.endsWith(QUIZLET_CARD_SEPARATOR)).toBe(true)
  })
})
