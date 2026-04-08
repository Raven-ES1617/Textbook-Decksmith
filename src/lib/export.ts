import type { CardDraft } from './models.ts'

export const QUIZLET_CARD_SEPARATOR = ';'

function sanitizeInlineText(value: string) {
  return value.replace(/\t+/g, ' ').replace(/\r?\n+/g, ' ').trim()
}

function sanitizeQuizletBlockText(value: string) {
  return sanitizeInlineText(value).replace(/;/gu, ',')
}

export function buildQuizletDefinition(card: CardDraft) {
  const chunks = [sanitizeQuizletBlockText(card.definition)]

  if (card.context.trim()) {
    chunks.push(sanitizeQuizletBlockText(card.context))
  }

  const translationParts = [sanitizeQuizletBlockText(card.translationRu)].filter(Boolean)
  const normalizedVariants = card.translationVariants
    .map((variant) => sanitizeQuizletBlockText(variant))
    .filter(Boolean)

  if (normalizedVariants.length > 0) {
    translationParts.push(`\u0432\u0430\u0440\u0438\u0430\u043d\u0442\u044b: ${normalizedVariants.join(', ')}`)
  }

  if (translationParts.length > 0) {
    chunks.push(translationParts.join(', '))
  }

  return chunks.filter(Boolean).join('\r\n\r\n')
}

export function buildQuizletTsv(cards: CardDraft[]) {
  return cards
    .filter(
      (card) =>
        card.term.trim() &&
        (card.definition.trim() || card.context.trim() || card.translationRu.trim() || card.translationVariants.length > 0),
    )
    .map((card) => `${sanitizeInlineText(card.term)}\t${buildQuizletDefinition(card)}${QUIZLET_CARD_SEPARATOR}`)
    .join('\r\n')
}

export async function copyTextToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return true
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.append(textarea)
  textarea.select()
  const success = document.execCommand('copy')
  textarea.remove()
  return success
}

export function downloadTsv(text: string, fileName = 'quizlet-import.tsv') {
  const blob = new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(url)
}
