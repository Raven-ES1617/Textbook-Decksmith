import {
  defaultOcrSettings,
  defaultOpenRouterCardModel,
  defaultOpenRouterOcrModel,
  defaultOpenRouterSettings,
  defaultQuizletProfile,
  type OcrSettings,
  type OpenRouterSettings,
  type QuizletProfile,
} from './models.ts'

const QUIZLET_PROFILE_KEY = 'decksmith.quizletProfile'
const OCR_SETTINGS_KEY = 'decksmith.ocrSettings'
const OPENROUTER_SETTINGS_KEY = 'decksmith.openRouterSettings'

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) {
    return fallback
  }

  try {
    return {
      ...fallback,
      ...JSON.parse(raw),
    }
  } catch {
    return fallback
  }
}

export function loadQuizletProfile() {
  if (typeof window === 'undefined') {
    return defaultQuizletProfile
  }

  return safeParse<QuizletProfile>(
    window.localStorage.getItem(QUIZLET_PROFILE_KEY),
    defaultQuizletProfile,
  )
}

export function saveQuizletProfile(profile: QuizletProfile) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(QUIZLET_PROFILE_KEY, JSON.stringify(profile))
}

export function loadOcrSettings() {
  if (typeof window === 'undefined') {
    return defaultOcrSettings
  }

  return safeParse<OcrSettings>(
    window.localStorage.getItem(OCR_SETTINGS_KEY),
    defaultOcrSettings,
  )
}

export function saveOcrSettings(settings: OcrSettings) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(OCR_SETTINGS_KEY, JSON.stringify(settings))
}

export function loadOpenRouterSettings() {
  if (typeof window === 'undefined') {
    return defaultOpenRouterSettings
  }

  const fallback = {
    ...defaultOpenRouterSettings,
    siteUrl: window.location.origin || defaultOpenRouterSettings.siteUrl,
  }

  const loaded = safeParse<OpenRouterSettings>(window.localStorage.getItem(OPENROUTER_SETTINGS_KEY), fallback)

  return {
    ...loaded,
    ocrModel:
      !loaded.ocrModel || loaded.ocrModel === 'openrouter/free' || loaded.ocrModel === 'google/gemma-3-12b-it:free'
        ? defaultOpenRouterOcrModel
        : loaded.ocrModel,
    model:
      !loaded.model || loaded.model === 'deepseek/deepseek-r1-distill-qwen-32b:free' || loaded.model === 'openrouter/free'
        ? defaultOpenRouterCardModel
        : loaded.model,
  }
}

export function saveOpenRouterSettings(settings: OpenRouterSettings) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(OPENROUTER_SETTINGS_KEY, JSON.stringify(settings))
}
