export interface ExternalLink {
  label: string
  url: string
  description: string
}

export const externalLinks = {
  openRouterKeys: {
    label: 'OpenRouter Keys',
    url: 'https://openrouter.ai/settings/keys',
    description: 'OpenRouter page for creating and managing API keys.',
  },
  openRouterApiKeys: {
    label: 'OpenRouter API Keys Docs',
    url: 'https://openrouter.ai/docs/api-keys',
    description: 'Official OpenRouter documentation about API authentication and keys.',
  },
  openRouterByok: {
    label: 'OpenRouter BYOK',
    url: 'https://openrouter.ai/docs/use-cases/byok',
    description: 'Official OpenRouter documentation for bring-your-own provider keys.',
  },
  openRouterVisionModel: {
    label: 'Gemma 3 27B Free',
    url: 'https://openrouter.ai/google/gemma-3-27b-it%3Afree',
    description: 'Suggested free OpenRouter vision model for OCR.',
  },
  openRouterReasoningModel: {
    label: 'Qwen3 Next 80B A3B Free',
    url: 'https://openrouter.ai/qwen/qwen3-next-80b-a3b-instruct%3Afree',
    description: 'Suggested free OpenRouter text model for card generation and translation.',
  },
  quizletNew: {
    label: 'Quizlet New',
    url: 'https://quizlet.new',
    description: 'Opens a new Quizlet set in the browser profile where the user is already signed in.',
  },
  quizletLogin: {
    label: 'Quizlet Login',
    url: 'https://quizlet.com/login',
    description: 'Quizlet login page for the local browser profile.',
  },
  quizletImportHelp: {
    label: 'Quizlet Import Help',
    url: 'https://help.quizlet.com/hc/en-us/articles/360029977151-Creating-sets-by-importing-content',
    description: 'Official Quizlet guide for importing flashcards from text.',
  },
  quizletCreateHelp: {
    label: 'Quizlet Create Help',
    url: 'https://help.quizlet.com/hc/en-us/articles/360029780752-Creating-flashcard-sets',
    description: 'Official Quizlet article about creating flashcard sets.',
  },
  quizletScanHelp: {
    label: 'Quizlet Scan Help',
    url: 'https://help.quizlet.com/hc/en-ca/articles/360030936511-Creating-a-set-by-scanning-a-document',
    description: 'Official Quizlet explanation of scanning documents inside the Quizlet app.',
  },
  openRouterImages: {
    label: 'OpenRouter Image Inputs',
    url: 'https://openrouter.ai/docs/features/multimodal/images',
    description: 'Official OpenRouter guide for sending image inputs to multimodal models.',
  },
  pdfJs: {
    label: 'PDF.js',
    url: 'https://mozilla.github.io/pdf.js/',
    description: 'Mozilla PDF.js documentation used for first-page PDF rendering.',
  },
} satisfies Record<string, ExternalLink>

export const linkList = Object.values(externalLinks)
