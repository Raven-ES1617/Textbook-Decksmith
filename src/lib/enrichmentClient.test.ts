import { describe, expect, it } from 'vitest'
import { findLanguageMismatches, parseEnrichmentResponse } from './enrichmentClient.ts'

describe('findLanguageMismatches', () => {
  it('flags German cards when definition or context are returned in English', () => {
    const mismatches = findLanguageMismatches('de', [
      {
        id: '1',
        word: 'besteht',
        definition: 'is composed of, consists of',
        context: 'The human body consists of many complex systems working together.',
      },
    ])

    expect(mismatches).toEqual(['besteht'])
  })

  it('accepts German cards when definition and context stay in German', () => {
    const mismatches = findLanguageMismatches('de', [
      {
        id: '1',
        word: 'besteht',
        definition: 'setzt sich aus etwas zusammen',
        context: 'Das Bewegungssystem besteht aus vielen Teilen.',
      },
    ])

    expect(mismatches).toEqual([])
  })

  it('flags German cards when content words stay in English without obvious stop words', () => {
    const mismatches = findLanguageMismatches('de', [
      {
        id: '1',
        word: 'Bewegungssystem',
        definition: 'locomotor system, musculoskeletal system',
        context: 'Understanding the movement system is crucial for physical therapy.',
      },
    ])

    expect(mismatches).toEqual(['Bewegungssystem'])
  })

  it('accepts Russian cards when definition and context stay in Russian', () => {
    const mismatches = findLanguageMismatches('ru', [
      {
        id: '1',
        word: 'система',
        definition: 'совокупность связанных элементов',
        context: 'Двигательная система человека включает кости и мышцы.',
      },
    ])

    expect(mismatches).toEqual([])
  })

  it('accepts Russian cards with clean Unicode text', () => {
    const mismatches = findLanguageMismatches('ru', [
      {
        id: '1',
        word: '\u0441\u0438\u0441\u0442\u0435\u043c\u0430',
        definition: '\u0441\u043e\u0432\u043e\u043a\u0443\u043f\u043d\u043e\u0441\u0442\u044c \u0441\u0432\u044f\u0437\u0430\u043d\u043d\u044b\u0445 \u044d\u043b\u0435\u043c\u0435\u043d\u0442\u043e\u0432',
        context:
          '\u0414\u0432\u0438\u0433\u0430\u0442\u0435\u043b\u044c\u043d\u0430\u044f \u0441\u0438\u0441\u0442\u0435\u043c\u0430 \u0447\u0435\u043b\u043e\u0432\u0435\u043a\u0430 \u0432\u043a\u043b\u044e\u0447\u0430\u0435\u0442 \u043a\u043e\u0441\u0442\u0438 \u0438 \u043c\u044b\u0448\u0446\u044b.',
      },
    ])

    expect(mismatches).toEqual([])
  })

  it('repairs a malformed JSON response with missing commas between array objects', () => {
    const parsed = parseEnrichmentResponse(`{
      "pageContext": "Kapitel ueber den menschlichen Koerper",
      "items": [
        {
          "id": "1",
          "word": "besteht",
          "definition": "setzt sich aus etwas zusammen",
          "context": "Das Bewegungssystem besteht aus vielen Teilen.",
          "translationRu": "состоит",
          "translationVariants": ["состоит", "состоит из"]
        }
        {
          "id": "2",
          "word": "System",
          "definition": "eine geordnete Gesamtheit von Teilen",
          "context": "Der menschliche Koerper ist ein komplexes System.",
          "translationRu": "система",
          "translationVariants": ["система"]
        }
      ]
    }`)

    expect(Array.isArray(parsed.items)).toBe(true)
    expect((parsed.items as Array<{ id: string }>).map((item) => item.id)).toEqual(['1', '2'])
  })
})
