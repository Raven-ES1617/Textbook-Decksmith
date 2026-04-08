/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getBuiltinVerificationPack } from './builtinVerification.ts'
import { enrichWordsViaOpenRouter } from './enrichmentClient.ts'
import { buildCardsFromWords, extractUniqueWords, mergeWordCandidates } from './parser.ts'
import {
  type AiEnrichmentProgress,
  type CardDraft,
  type InputMode,
  type OcrRun,
  type OcrSettings,
  type OpenRouterSettings,
  type QuizletProfile,
  type SourceAsset,
  type SourceLanguage,
  type VerificationPack,
  type WordCandidate,
} from './models.ts'
import {
  loadOcrSettings,
  loadOpenRouterSettings,
  loadQuizletProfile,
  saveOcrSettings,
  saveOpenRouterSettings,
  saveQuizletProfile,
} from './storage.ts'
import { mergeVerificationPacks } from './verification.ts'

const idleProgress: AiEnrichmentProgress = {
  busy: false,
  status: '',
  progress: 0,
  log: [],
}

interface WorkflowContextValue {
  mode: InputMode | null
  setMode: (mode: InputMode | null) => void
  sourceLanguage: SourceLanguage
  setSourceLanguage: (language: SourceLanguage) => void
  sourceAsset: SourceAsset | null
  setSourceAsset: (asset: SourceAsset | null) => void
  builtinVerificationPack: VerificationPack | null
  verificationPack: VerificationPack | null
  effectiveVerificationPack: VerificationPack | null
  setVerificationPack: (pack: VerificationPack | null) => void
  getEffectiveVerificationPack: () => Promise<VerificationPack | null>
  sourceText: string
  setSourceText: (text: string) => void
  words: WordCandidate[]
  setWords: (words: WordCandidate[]) => void
  cards: CardDraft[]
  setCards: (cards: CardDraft[]) => void
  pageContext: string
  setPageContext: (value: string) => void
  aiProgress: AiEnrichmentProgress
  resetAiProgress: () => void
  enrichCardsWithAi: () => Promise<void>
  ocrRuns: OcrRun[]
  setOcrRuns: (runs: OcrRun[]) => void
  selectedRunId: string
  setSelectedRunId: (id: string) => void
  quizletProfile: QuizletProfile
  setQuizletProfile: (profile: QuizletProfile) => void
  openRouterSettings: OpenRouterSettings
  setOpenRouterSettings: (settings: OpenRouterSettings) => void
  ocrSettings: OcrSettings
  setOcrSettings: (settings: OcrSettings) => void
  sourceConfidence: number
  setSourceConfidence: (value: number) => void
  buildWordsFromCurrentText: () => Promise<WordCandidate[]>
  buildCardsFromCurrentWords: () => Promise<CardDraft[]>
  resetFlow: () => void
}

const WorkflowContext = createContext<WorkflowContextValue | null>(null)

export function WorkflowProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<InputMode | null>(null)
  const [sourceLanguage, setSourceLanguage] = useState<SourceLanguage>('en')
  const [sourceAsset, setSourceAsset] = useState<SourceAsset | null>(null)
  const [builtinVerificationPack, setBuiltinVerificationPack] = useState<VerificationPack | null>(null)
  const [verificationPack, setVerificationPack] = useState<VerificationPack | null>(null)
  const [sourceText, setSourceText] = useState('')
  const [words, setWords] = useState<WordCandidate[]>([])
  const [cards, setCards] = useState<CardDraft[]>([])
  const [pageContext, setPageContext] = useState('')
  const [aiProgress, setAiProgress] = useState<AiEnrichmentProgress>(idleProgress)
  const [ocrRuns, setOcrRuns] = useState<OcrRun[]>([])
  const [selectedRunId, setSelectedRunId] = useState('')
  const [sourceConfidence, setSourceConfidence] = useState(100)
  const [quizletProfileState, setQuizletProfileState] = useState<QuizletProfile>(() => loadQuizletProfile())
  const [openRouterSettingsState, setOpenRouterSettingsState] = useState<OpenRouterSettings>(() =>
    loadOpenRouterSettings(),
  )
  const [ocrSettingsState, setOcrSettingsState] = useState<OcrSettings>(() => loadOcrSettings())

  useEffect(() => {
    let alive = true

    void getBuiltinVerificationPack().then((pack) => {
      if (alive) {
        setBuiltinVerificationPack(pack)
      }
    })

    return () => {
      alive = false
    }
  }, [])

  const setQuizletProfile = useCallback((profile: QuizletProfile) => {
    setQuizletProfileState(profile)
    saveQuizletProfile(profile)
  }, [])

  const setOpenRouterSettings = useCallback((settings: OpenRouterSettings) => {
    setOpenRouterSettingsState(settings)
    saveOpenRouterSettings(settings)
  }, [])

  const setOcrSettings = useCallback((settings: OcrSettings) => {
    setOcrSettingsState(settings)
    saveOcrSettings(settings)
  }, [])

  const resetAiProgress = useCallback(() => {
    setAiProgress(idleProgress)
  }, [])

  const getEffectiveVerificationPack = useCallback(async () => {
    const builtin = builtinVerificationPack ?? (await getBuiltinVerificationPack())

    if (!builtinVerificationPack) {
      setBuiltinVerificationPack(builtin)
    }

    return verificationPack ? mergeVerificationPacks(builtin, verificationPack) : builtin
  }, [builtinVerificationPack, verificationPack])

  const buildWordsFromCurrentText = useCallback(async () => {
    const pack = await getEffectiveVerificationPack()
    const extractedWords = extractUniqueWords(sourceText, pack ?? undefined)
    let mergedWords = extractedWords

    setWords((current) => {
      mergedWords = mergeWordCandidates(extractedWords, current)
      return mergedWords
    })

    return mergedWords
  }, [getEffectiveVerificationPack, sourceText])

  const buildCardsFromCurrentWords = useCallback(async () => {
    const pack = await getEffectiveVerificationPack()
    const nextPageContext = ''
    setPageContext(nextPageContext)
    const nextCards = buildCardsFromWords(words, sourceConfidence, {
      pageContext: nextPageContext,
      pack: pack ?? undefined,
    })
    setCards(nextCards)
    setAiProgress(idleProgress)
    return nextCards
  }, [getEffectiveVerificationPack, sourceConfidence, words])

  const enrichCardsWithAi = useCallback(async () => {
    const selectedWords = words.filter((word) => word.selected)

    if (!selectedWords.length) {
      return
    }

    setAiProgress({
      busy: true,
      status: 'Starting OpenRouter enrichment...',
      progress: 1,
      log: ['Preparing the OpenRouter request.'],
    })

    try {
      const result = await enrichWordsViaOpenRouter(
        {
          sourceLanguage,
          pageText: sourceText,
          settings: openRouterSettingsState,
          words: selectedWords.map((word) => ({
            id: word.id,
            word: word.word,
            context: word.context,
            replacementChoice: word.replacementChoice,
          })),
        },
        (message) => {
          setAiProgress((current) => ({
            busy: true,
            status: message.status,
            progress: Math.max(current.progress, message.progress),
            log:
              message.detail && message.detail !== current.log[current.log.length - 1]
                ? [...current.log.slice(-4), message.detail]
                : current.log,
          }))
        },
      )

      const itemMap = new Map(result.items.map((item) => [item.id, item]))

      setPageContext(result.pageContext || pageContext)
      setCards((current) =>
        current.map((card) => {
          const item = itemMap.get(card.id)

          if (!item) {
            return card
          }

          return {
            ...card,
            definition: item.definition || card.definition,
            context: item.context || card.context,
            translationRu: item.translationRu || card.translationRu,
            translationVariants: item.translationVariants.length ? item.translationVariants : card.translationVariants,
            notes: [...card.notes, 'AI enriched via OpenRouter'],
          }
        }),
      )

      setAiProgress({
        busy: false,
        status: 'OpenRouter enrichment finished.',
        progress: 100,
        log: ['Definitions, contexts, and translations were updated for selected words.'],
      })
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'OpenRouter enrichment failed.'
      setAiProgress((current) => ({
        busy: false,
        status: 'OpenRouter enrichment failed.',
        progress: current.progress,
        log: [...current.log.slice(-4), message],
      }))
      throw caught
    }
  }, [openRouterSettingsState, pageContext, sourceLanguage, sourceText, words])

  const resetFlow = useCallback(() => {
    setMode(null)
    setSourceLanguage('en')
    setSourceAsset(null)
    setVerificationPack(null)
    setSourceText('')
    setWords([])
    setCards([])
    setPageContext('')
    setAiProgress(idleProgress)
    setOcrRuns([])
    setSelectedRunId('')
    setSourceConfidence(100)
  }, [])

  const effectiveVerificationPack = useMemo(
    () =>
      builtinVerificationPack
        ? verificationPack
          ? mergeVerificationPacks(builtinVerificationPack, verificationPack)
          : builtinVerificationPack
        : verificationPack,
    [builtinVerificationPack, verificationPack],
  )

  const value: WorkflowContextValue = {
    mode,
    setMode,
    sourceLanguage,
    setSourceLanguage,
    sourceAsset,
    setSourceAsset,
    builtinVerificationPack,
    verificationPack,
    effectiveVerificationPack,
    setVerificationPack,
    getEffectiveVerificationPack,
    sourceText,
    setSourceText,
    words,
    setWords,
    cards,
    setCards,
    pageContext,
    setPageContext,
    aiProgress,
    resetAiProgress,
    enrichCardsWithAi,
    ocrRuns,
    setOcrRuns,
    selectedRunId,
    setSelectedRunId,
    quizletProfile: quizletProfileState,
    setQuizletProfile,
    openRouterSettings: openRouterSettingsState,
    setOpenRouterSettings,
    ocrSettings: ocrSettingsState,
    setOcrSettings,
    sourceConfidence,
    setSourceConfidence,
    buildWordsFromCurrentText,
    buildCardsFromCurrentWords,
    resetFlow,
  }

  return <WorkflowContext.Provider value={value}>{children}</WorkflowContext.Provider>
}

export function useWorkflow() {
  const context = useContext(WorkflowContext)

  if (!context) {
    throw new Error('useWorkflow must be used inside WorkflowProvider')
  }

  return context
}

export function useSelectedRun() {
  const { ocrRuns, selectedRunId } = useWorkflow()
  return ocrRuns.find((run) => run.id === selectedRunId) ?? ocrRuns[0] ?? null
}
