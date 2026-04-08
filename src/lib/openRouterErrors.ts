interface OpenRouterErrorPayload {
  error?: {
    message?: unknown
    metadata?: unknown
  }
  message?: unknown
  metadata?: unknown
}

function cleanDetail(value: string) {
  return value.replace(/\s+/gu, ' ').trim()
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

function extractErrorDetails(value: unknown, depth = 0): string[] {
  if (depth > 3 || value == null) {
    return []
  }

  if (typeof value === 'string') {
    const cleaned = cleanDetail(value)
    return cleaned ? [cleaned] : []
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return [String(value)]
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => extractErrorDetails(entry, depth + 1))
  }

  if (typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).flatMap((entry) => extractErrorDetails(entry, depth + 1))
  }

  return []
}

function findNumericMetadataValue(
  value: unknown,
  candidateKeys: string[],
  depth = 0,
): number | undefined {
  if (depth > 4 || value == null) {
    return undefined
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return undefined
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = findNumericMetadataValue(entry, candidateKeys, depth + 1)

      if (found !== undefined) {
        return found
      }
    }

    return undefined
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>

    for (const [key, entry] of Object.entries(record)) {
      const normalizedKey = key.toLocaleLowerCase()

      if (candidateKeys.some((candidate) => normalizedKey.includes(candidate))) {
        if (typeof entry === 'number' && Number.isFinite(entry)) {
          return entry
        }

        if (typeof entry === 'string') {
          const parsed = Number(entry)

          if (Number.isFinite(parsed)) {
            return parsed
          }
        }
      }

      const nested = findNumericMetadataValue(entry, candidateKeys, depth + 1)

      if (nested !== undefined) {
        return nested
      }
    }
  }

  return undefined
}

function formatResetDate(timestamp: number | undefined) {
  if (timestamp === undefined) {
    return ''
  }

  const date = new Date(timestamp)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(date)
}

function formatRateLimitMessage(payload: OpenRouterErrorPayload, modelChain: string[]) {
  const metadataCandidates = [payload.error?.metadata, payload.metadata]
  const limit = metadataCandidates
    .map((entry) => findNumericMetadataValue(entry, ['limit', 'max', 'quota']))
    .find((value) => value !== undefined)
  const remaining = metadataCandidates
    .map((entry) => findNumericMetadataValue(entry, ['remaining', 'left']))
    .find((value) => value !== undefined)
  const resetTimestamp = metadataCandidates
    .map((entry) => findNumericMetadataValue(entry, ['reset', 'retry', 'refresh']))
    .find((value) => value !== undefined && value > 1_000_000_000_000)
  const resetText = formatResetDate(resetTimestamp)
  const remainingText =
    remaining !== undefined && limit !== undefined
      ? `Remaining free requests today: ${remaining}/${limit}.`
      : limit !== undefined
        ? `Daily free request limit: ${limit}.`
        : ''

  return [
    'OpenRouter free daily model limit reached.',
    remainingText,
    resetText ? `The free-model quota resets on ${resetText}.` : '',
    'Use a paid model on the cards page or wait for the daily reset.',
    `Models tried: ${modelChain.join(' -> ')}.`,
  ]
    .filter(Boolean)
    .join(' ')
}

export function isNetworkFetchError(errorMessage: string) {
  const normalized = errorMessage.toLocaleLowerCase()
  return normalized.includes('failed to fetch') || normalized.includes('networkerror') || normalized.includes('load failed')
}

export async function parseOpenRouterErrorMessage(response: Response, modelChain: string[]) {
  try {
    const payload = (await response.json()) as OpenRouterErrorPayload
    const baseMessage = cleanDetail(
      String(payload.error?.message ?? payload.message ?? `${response.status} ${response.statusText}`),
    )
    const normalizedBaseMessage = baseMessage.toLocaleLowerCase()

    if (
      normalizedBaseMessage.includes('free-models-per-day') ||
      (normalizedBaseMessage.includes('rate limit exceeded') && normalizedBaseMessage.includes('free'))
    ) {
      return formatRateLimitMessage(payload, modelChain)
    }

    const details = dedupePreserveOrder([
      ...extractErrorDetails(payload.error?.metadata),
      ...extractErrorDetails(payload.metadata),
    ])
      .filter((item) => item.toLocaleLowerCase() !== normalizedBaseMessage)
      .filter((item) => !/^\d+(?:\.\d+)?$/u.test(item))
      .slice(0, 4)
      .join('. ')

    return details
      ? `${baseMessage}. ${details}. Models tried: ${modelChain.join(' -> ')}.`
      : `${baseMessage}. Models tried: ${modelChain.join(' -> ')}.`
  } catch {
    return `${response.status} ${response.statusText}. Models tried: ${modelChain.join(' -> ')}.`
  }
}
