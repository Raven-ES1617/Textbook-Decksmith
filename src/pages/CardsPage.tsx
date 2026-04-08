import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorkflow } from '../lib/workflow.tsx'

const MODEL_SUGGESTIONS = [
  {
    id: 'qwen/qwen3-next-80b-a3b-instruct:free',
    label: 'qwen/qwen3-next-80b-a3b-instruct:free',
    note: 'Recommended free long-context route',
  },
  { id: 'openai/gpt-oss-120b:free', label: 'openai/gpt-oss-120b:free', note: 'Free OpenAI OSS alternative' },
  {
    id: 'deepseek/deepseek-r1-distill-qwen-32b:free',
    label: 'deepseek/deepseek-r1-distill-qwen-32b:free',
    note: 'Free DeepSeek-style alternative',
  },
  { id: 'qwen/qwen3.6-plus:free', label: 'qwen/qwen3.6-plus:free', note: 'Smaller free Qwen route' },
  { id: 'deepseek/deepseek-chat', label: 'deepseek/deepseek-chat', note: 'Paid DeepSeek route' },
] as const

export function CardsPage() {
  const navigate = useNavigate()
  const {
    aiProgress,
    buildCardsFromCurrentWords,
    cards,
    enrichCardsWithAi,
    openRouterSettings,
    pageContext,
    setCards,
    setOpenRouterSettings,
    setPageContext,
    words,
  } = useWorkflow()
  const [error, setError] = useState('')
  const sourceSentenceById = new Map(
    words.map((word) => [word.id, word.context]),
  )

  useEffect(() => {
    let alive = true

    if (!cards.length && words.some((word) => word.selected)) {
      void buildCardsFromCurrentWords().catch((caught) => {
        if (alive) {
          setError(caught instanceof Error ? caught.message : 'Could not build cards.')
        }
      })
    }

    return () => {
      alive = false
    }
  }, [buildCardsFromCurrentWords, cards.length, words])

  function updateCard(
    cardId: string,
    field: 'term' | 'definition' | 'context' | 'translationRu' | 'translationVariants',
    value: string,
  ) {
    setCards(
      cards.map((card) =>
        card.id === cardId
          ? {
              ...card,
              [field]:
                field === 'translationVariants'
                  ? value
                      .split(/[,;]\s*/u)
                      .map((item) => item.trim())
                      .filter(Boolean)
                  : value,
            }
          : card,
      ),
    )
  }

  async function handleAiEnrichment() {
    setError('')

    try {
      await enrichCardsWithAi()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not enrich cards through OpenRouter.')
    }
  }

  if (!cards.length && !words.some((word) => word.selected)) {
    return (
      <section className="page-card">
        <div className="page-head">
          <p className="eyebrow">Cards</p>
          <h2>No words selected yet</h2>
          <p className="subtle">Go back to the words step and choose the words for export.</p>
        </div>
      </section>
    )
  }

  if (!cards.length && words.some((word) => word.selected) && !error) {
    return (
      <section className="page-card">
        <div className="page-head">
          <p className="eyebrow">Step 5</p>
          <h2>Building draft cards</h2>
          <p className="subtle">Preparing draft cards.</p>
        </div>
      </section>
    )
  }

  if (error && !cards.length) {
    return (
      <section className="page-card">
        <div className="page-head">
          <p className="eyebrow">Cards</p>
          <h2>Could not build cards</h2>
          <p className="subtle">{error}</p>
        </div>
      </section>
    )
  }

  return (
    <section className="page-card">
      <div className="page-head">
        <p className="eyebrow">Step 5</p>
        <h2>Card editor</h2>
        <p className="subtle">Draft cards appear immediately. Generation fills definitions, examples, and translation variants.</p>
      </div>

      <div className="form-grid">
        <label className="field">
          <span>Model</span>
          <input
            list="openrouter-model-suggestions"
            value={openRouterSettings.model}
            onChange={(event) =>
              setOpenRouterSettings({
                ...openRouterSettings,
                model: event.target.value,
              })
            }
          />
          <datalist id="openrouter-model-suggestions">
            {MODEL_SUGGESTIONS.map((model) => (
              <option key={model.id} value={model.id}>
                {model.note}
              </option>
            ))}
          </datalist>
        </label>
      </div>

      <div className="status-box">
        <strong>API and model</strong>
        <span>
          API key: start page. Model:
          {' '}
          <code>{openRouterSettings.model}</code>
          .
        </span>
      </div>

      <div className="action-row">
        <button
          className="secondary-button"
          type="button"
          onClick={() => void handleAiEnrichment()}
          disabled={aiProgress.busy || !openRouterSettings.apiKey.trim()}
        >
          {aiProgress.busy ? 'Generating...' : 'Generate'}
        </button>
      </div>

      {(aiProgress.busy || aiProgress.status) && (
        <div className="status-box">
          <strong>{aiProgress.status || 'Generation'}</strong>
          <div className="progress-bar" aria-hidden="true">
            <div className="progress-bar-fill" style={{ width: `${aiProgress.progress}%` }} />
          </div>
          <span>{aiProgress.progress}%</span>
          {aiProgress.log.length > 0 && (
            <ul className="compact-list">
              {aiProgress.log.map((entry) => (
                <li key={entry}>{entry}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && <p className="error-text">{error}</p>}
      {!openRouterSettings.apiKey.trim() && (
        <p className="error-text">Add the API key on the start page to generate definitions, examples, and translations.</p>
      )}

      <label className="field">
        <span>Page context</span>
        <textarea rows={3} value={pageContext} onChange={(event) => setPageContext(event.target.value)} />
      </label>

      <div className="cards-table">
        {cards.map((card, index) => (
          <article className="card-row card-row-wide-tall" key={card.id}>
            <div className="card-index">{index + 1}</div>
            <label className="field">
              <span>Term</span>
              <input value={card.term} onChange={(event) => updateCard(card.id, 'term', event.target.value)} />
            </label>
            <label className="field">
              <span>Definition</span>
              <textarea
                rows={3}
                value={card.definition}
                onChange={(event) => updateCard(card.id, 'definition', event.target.value)}
              />
            </label>
            <label className="field">
              <span>Context</span>
              <textarea
                rows={3}
                value={card.context}
                onChange={(event) => updateCard(card.id, 'context', event.target.value)}
              />
            </label>
            <label className="field">
              <span>Primary Russian translation</span>
              <input
                value={card.translationRu}
                onChange={(event) => updateCard(card.id, 'translationRu', event.target.value)}
              />
            </label>
            <label className="field">
              <span>Translation variants</span>
              <textarea
                rows={2}
                value={card.translationVariants.join(', ')}
                onChange={(event) => updateCard(card.id, 'translationVariants', event.target.value)}
              />
            </label>
            {sourceSentenceById.get(card.id) && (
              <div className="card-source">
                <strong>Source sentence</strong>
                <p>{sourceSentenceById.get(card.id)}</p>
              </div>
            )}
          </article>
        ))}
      </div>

      <div className="action-row">
        <button className="ghost-button" type="button" onClick={() => navigate('/words')}>
          Back
        </button>
        <button className="primary-button" type="button" onClick={() => navigate('/export')} disabled={aiProgress.busy}>
          Continue to export
        </button>
      </div>
    </section>
  )
}
