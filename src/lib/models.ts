export type SourceKind = 'image' | 'pdf'

export type PreprocessRecipe = 'balanced' | 'otsu' | 'adaptive'

export type InputMode = 'ocr' | 'manual'
export type SourceLanguage = 'en' | 'de' | 'ru'

export type WizardStep = 'mode' | 'ocr' | 'text' | 'words' | 'cards' | 'export'

export interface SourceAsset {
  id: string
  fileName: string
  kind: SourceKind
  dataUrl: string
  width: number
  height: number
  pageCount: number
  note?: string
}

export interface ImageVariant {
  id: PreprocessRecipe
  label: string
  summary: string
  dataUrl: string
  width: number
  height: number
}

export interface OcrWord {
  text: string
  confidence: number
}

export interface OcrRun {
  id: string
  variantId: PreprocessRecipe
  label: string
  summary: string
  dataUrl: string
  text: string
  confidence: number
  score: number
  words: OcrWord[]
  parseableLines: number
  knownWordRatio: number
  notes: string[]
}

export interface CardDraft {
  id: string
  term: string
  definition: string
  context: string
  translationRu: string
  translationVariants: string[]
  confidence: number
  notes: string[]
}

export interface WordCandidate {
  id: string
  word: string
  normalized: string
  occurrences: number
  context: string
  selected: boolean
  translationRu: string
  suggestions: Suggestion[]
  replacementChoice: string
}

export interface Suggestion {
  candidate: string
  score: number
  reason: string
}

export interface VerificationPack {
  sourceLabel: string
  tokenFrequency: Record<string, number>
  bigramFrequency: Record<string, number>
  trigramIndex: Record<string, string[]>
  glossary: Record<string, string>
  totalTokens: number
  knownWords?: Set<string>
}

export interface QuizletProfile {
  displayName: string
  importUrl: string
  loginUrl: string
  notes: string
}

export interface OcrSettings {
  rotationDegrees: number
}

export interface OpenRouterSettings {
  apiKey: string
  model: string
  ocrModel: string
  appName: string
  siteUrl: string
}

export interface AiEnrichmentProgress {
  busy: boolean
  status: string
  progress: number
  log: string[]
}

export const defaultOpenRouterCardModel = 'qwen/qwen3-next-80b-a3b-instruct:free'
export const defaultOpenRouterOcrModel = 'google/gemma-3-27b-it:free'

export const defaultQuizletProfile: QuizletProfile = {
  displayName: '',
  importUrl: 'https://quizlet.new',
  loginUrl: 'https://quizlet.com/login',
  notes: '',
}

export const defaultOcrSettings: OcrSettings = {
  rotationDegrees: 0,
}

export const defaultOpenRouterSettings: OpenRouterSettings = {
  apiKey: '',
  model: defaultOpenRouterCardModel,
  ocrModel: defaultOpenRouterOcrModel,
  appName: 'Textbook Decksmith',
  siteUrl: 'http://localhost:5173',
}
