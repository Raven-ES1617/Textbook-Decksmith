import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { recognizeVariants } from '../lib/ocr.ts'
import { buildVariants, loadSourceAsset } from '../lib/preprocess.ts'
import { useWorkflow } from '../lib/workflow.tsx'

const OCR_MODEL_SUGGESTIONS = [
  { id: 'google/gemma-3-27b-it:free', note: 'Recommended free OCR vision model' },
  { id: 'google/gemma-3-12b-it:free', note: 'Smaller free OCR vision fallback' },
  { id: 'qwen/qwen2.5-vl-32b-instruct', note: 'Higher-quality paid Qwen vision option' },
] as const

export function OcrPage() {
  const navigate = useNavigate()
  const {
    getEffectiveVerificationPack,
    mode,
    openRouterSettings,
    ocrRuns,
    ocrSettings,
    selectedRunId,
    setCards,
    setOcrRuns,
    setOcrSettings,
    setOpenRouterSettings,
    setPageContext,
    setSourceLanguage,
    setSelectedRunId,
    setSourceAsset,
    setSourceConfidence,
    setSourceText,
    setWords,
    sourceLanguage,
    sourceAsset,
  } = useWorkflow()
  const [status, setStatus] = useState('Upload a photo or PDF and start OCR.')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSource(file: File) {
    setBusy(true)
    setError('')
    setStatus('Preparing the page...')

    try {
      const asset = await loadSourceAsset(file, { rotationDegrees: ocrSettings.rotationDegrees })
      setSourceAsset(asset)
      setOcrRuns([])
      setSelectedRunId('')
      setSourceText('')
      setSourceConfidence(100)
      setPageContext('')
      setStatus(`Source ready: ${asset.fileName}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not prepare the source.')
      setStatus('Image preparation failed.')
    } finally {
      setBusy(false)
    }
  }

  async function runOcr() {
    if (!sourceAsset) {
      setError('Upload a photo or PDF first.')
      return
    }

    setBusy(true)
    setError('')
    setStatus('Building preprocessing variants...')

    try {
      const variants = await buildVariants(sourceAsset, {
        rotationDegrees: ocrSettings.rotationDegrees,
      })
      const pack = await getEffectiveVerificationPack()
      const runs = await recognizeVariants(
        variants,
        ocrSettings,
        openRouterSettings,
        sourceLanguage,
        pack ?? undefined,
        setStatus,
      )
      setOcrRuns(runs)

      if (runs[0]) {
        setSelectedRunId(runs[0].id)
        setSourceText(runs[0].text)
        setSourceConfidence(runs[0].confidence)
      }

      setWords([])
      setCards([])
      setPageContext('')
      setStatus(
        runs.length === variants.length
          ? 'OCR finished. Continue to the text page.'
          : `OCR finished with ${runs.length} usable variant(s).`,
      )
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'OCR failed.')
      setStatus('OCR finished with an error.')
    } finally {
      setBusy(false)
    }
  }

  function selectRun(runId: string) {
    setSelectedRunId(runId)
    const run = ocrRuns.find((item) => item.id === runId)
    if (!run) {
      return
    }

    setSourceText(run.text)
    setSourceConfidence(run.confidence)
    setWords([])
    setCards([])
    setPageContext('')
  }

  const selectedRun = ocrRuns.find((item) => item.id === selectedRunId) ?? ocrRuns[0] ?? null

  if (mode !== 'ocr') {
    return (
      <section className="page-card">
        <div className="page-head">
          <p className="eyebrow">OCR</p>
          <h2>OCR mode is not active</h2>
          <p className="subtle">Go back and switch to OCR mode.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="page-card">
      <div className="page-head">
        <p className="eyebrow">Step 2</p>
        <h2>OCR from the page image</h2>
        <p className="subtle">Upload a page, run OCR on a few variants, then choose the cleanest result.</p>
      </div>

      <div className="form-grid">
        <label className="field">
          <span>Photo or PDF</span>
          <input
            type="file"
            accept="image/*,.pdf"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) {
                void handleSource(file)
              }
            }}
          />
        </label>

        <label className="field">
          <span>{`Page rotation: ${ocrSettings.rotationDegrees}°`}</span>
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={ocrSettings.rotationDegrees}
            onChange={(event) =>
              setOcrSettings({
                ...ocrSettings,
                rotationDegrees: Number(event.target.value),
              })
            }
          />
        </label>
        <label className="field">
          <span>Expected source language</span>
          <select value={sourceLanguage} onChange={(event) => setSourceLanguage(event.target.value as 'en' | 'de' | 'ru')}>
            <option value="en">English</option>
            <option value="de">German</option>
            <option value="ru">Russian</option>
          </select>
        </label>
        <label className="field">
          <span>OCR model</span>
          <input
            list="openrouter-ocr-model-suggestions"
            value={openRouterSettings.ocrModel}
            onChange={(event) =>
              setOpenRouterSettings({
                ...openRouterSettings,
                ocrModel: event.target.value,
              })
            }
          />
          <datalist id="openrouter-ocr-model-suggestions">
            {OCR_MODEL_SUGGESTIONS.map((model) => (
              <option key={model.id} value={model.id}>
                {model.note}
              </option>
            ))}
          </datalist>
        </label>
      </div>

      <div className="action-row">
        <button className="ghost-button" type="button" onClick={() => navigate('/')}>
          Back
        </button>
        <button
          className="primary-button"
          type="button"
          onClick={runOcr}
          disabled={!sourceAsset || busy || !openRouterSettings.apiKey.trim()}
        >
          {busy ? 'Running OCR...' : 'Run OCR'}
        </button>
        <button className="secondary-button" type="button" onClick={() => navigate('/text')} disabled={!ocrRuns.length}>
          Continue to text
        </button>
      </div>

      <div className="status-box">
        <strong>Status</strong>
        <span>{status}</span>
        {!openRouterSettings.apiKey.trim() && (
          <span className="error-text">Add the API key on the start page before running OCR.</span>
        )}
        {error && <span className="error-text">{error}</span>}
      </div>

      {sourceAsset?.dataUrl && (
        <div className="preview-card">
          <img src={sourceAsset.dataUrl} alt={`Source ${sourceAsset.fileName}`} />
        </div>
      )}

      {ocrRuns.length > 0 && (
        <div className="variant-list">
          {ocrRuns.map((run) => (
            <label className={`variant-card ${selectedRunId === run.id ? 'selected' : ''}`} key={run.id}>
              <input
                type="radio"
                name="ocr-run"
                checked={selectedRunId === run.id}
                onChange={() => selectRun(run.id)}
              />
              <div>
                <strong>{run.label}</strong>
                <p>{run.summary}</p>
                <div className="metric-row">
                  <span>score {run.score.toFixed(0)}</span>
                  <span>quality {run.confidence.toFixed(1)}%</span>
                  <span>known ratio {(run.knownWordRatio * 100).toFixed(0)}%</span>
                </div>
                {run.notes.length > 0 && (
                  <ul className="compact-list">
                    {run.notes.slice(0, 4).map((note) => (
                      <li key={`${run.id}-${note}`}>{note}</li>
                    ))}
                  </ul>
                )}
              </div>
            </label>
          ))}
        </div>
      )}

      {selectedRun && (
        <div className="status-box">
          <strong>Selected transcription</strong>
          <span>This text goes to the next step. Fix mistakes here or later on the words page.</span>
          <label className="field">
            <span>OCR output</span>
            <textarea rows={8} value={selectedRun.text} readOnly />
          </label>
        </div>
      )}
    </section>
  )
}
