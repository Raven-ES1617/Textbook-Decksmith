import { useNavigate } from 'react-router-dom'
import { externalLinks } from '../lib/links.ts'
import { useWorkflow } from '../lib/workflow.tsx'

const OCR_MODEL_SUGGESTIONS = [
  {
    id: 'google/gemma-3-27b-it:free',
    note: 'Recommended free OCR vision model',
  },
  {
    id: 'google/gemma-3-12b-it:free',
    note: 'Smaller free OCR vision fallback',
  },
  {
    id: 'qwen/qwen2.5-vl-32b-instruct',
    note: 'Higher-quality paid OCR vision model',
  },
] as const

const CARD_MODEL_SUGGESTIONS = [
  {
    id: 'qwen/qwen3-next-80b-a3b-instruct:free',
    note: 'Recommended free card model',
  },
  {
    id: 'openai/gpt-oss-120b:free',
    note: 'Free long-context alternative',
  },
  {
    id: 'deepseek/deepseek-r1-distill-qwen-32b:free',
    note: 'Free DeepSeek-style alternative',
  },
] as const

export function StartPage() {
  const navigate = useNavigate()
  const { openRouterSettings, resetFlow, setMode, setOpenRouterSettings } = useWorkflow()
  const hasApiKey = openRouterSettings.apiKey.trim().length > 0

  function chooseMode(mode: 'ocr' | 'manual') {
    resetFlow()
    setMode(mode)
    navigate(mode === 'ocr' ? '/ocr' : '/text')
  }

  return (
    <section className="page-card">
      <div className="page-head">
        <p className="eyebrow">Step 1</p>
        <h2>Choose the workflow mode</h2>
        <p className="subtle">Set the API key and models, then choose OCR or manual mode.</p>
      </div>

      <div className="status-box">
        <strong>Required API setup</strong>
        <span>
          Provider:
          {' '}
          <code>OpenRouter</code>
          . Use one
          {' '}
          <code>OpenRouter API key</code>
          {' '}
          for OCR model
          {' '}
          <code>{openRouterSettings.ocrModel}</code>
          {' '}
          and card model
          {' '}
          <code>{openRouterSettings.model}</code>
          .
        </span>
      </div>

      <div className="form-grid">
        <label className="field">
          <span>OpenRouter API key</span>
          <input
            type="password"
            autoComplete="off"
            value={openRouterSettings.apiKey}
            placeholder="sk-or-v1-..."
            onChange={(event) =>
              setOpenRouterSettings({
                ...openRouterSettings,
                apiKey: event.target.value,
              })
            }
          />
        </label>

        <label className="field">
          <span>OCR model</span>
          <input
            list="start-ocr-model-suggestions"
            value={openRouterSettings.ocrModel}
            onChange={(event) =>
              setOpenRouterSettings({
                ...openRouterSettings,
                ocrModel: event.target.value,
              })
            }
          />
          <datalist id="start-ocr-model-suggestions">
            {OCR_MODEL_SUGGESTIONS.map((model) => (
              <option key={model.id} value={model.id}>
                {model.note}
              </option>
            ))}
          </datalist>
        </label>

        <label className="field">
          <span>Card generation model</span>
          <input
            list="start-card-model-suggestions"
            value={openRouterSettings.model}
            onChange={(event) =>
              setOpenRouterSettings({
                ...openRouterSettings,
                model: event.target.value,
              })
            }
          />
          <datalist id="start-card-model-suggestions">
            {CARD_MODEL_SUGGESTIONS.map((model) => (
              <option key={model.id} value={model.id}>
                {model.note}
              </option>
            ))}
          </datalist>
        </label>
      </div>

      <div className="status-box">
        <strong>Where to open the key</strong>
        <span>
          Open the
          {' '}
          <a href={externalLinks.openRouterKeys.url} target="_blank" rel="noreferrer">
            {externalLinks.openRouterKeys.label}
          </a>
          {' '}
          page, create an OpenRouter API key, then paste it here. Model references:
          {' '}
          <a href={externalLinks.openRouterVisionModel.url} target="_blank" rel="noreferrer">
            {externalLinks.openRouterVisionModel.label}
          </a>
          {' '}
          and
          {' '}
          <a href={externalLinks.openRouterReasoningModel.url} target="_blank" rel="noreferrer">
            {externalLinks.openRouterReasoningModel.label}
          </a>
          . For separate provider keys, use
          {' '}
          <a href={externalLinks.openRouterByok.url} target="_blank" rel="noreferrer">
            {externalLinks.openRouterByok.label}
          </a>
          .
        </span>
      </div>

      {!hasApiKey && (
        <p className="error-text">Add an OpenRouter API key before starting.</p>
      )}

      <div className="mode-grid">
        <button className="mode-card" type="button" onClick={() => chooseMode('ocr')} disabled={!hasApiKey}>
          <strong>Scan with OCR</strong>
          <span>Upload a photo or PDF, run OCR, then clean up the text before extracting words.</span>
        </button>

        <button className="mode-card" type="button" onClick={() => chooseMode('manual')}>
          <strong>Work without OCR</strong>
          <span>Paste the text and continue to word selection.</span>
        </button>
      </div>
    </section>
  )
}
