import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FindReplacePanel } from '../components/FindReplacePanel.tsx'
import { buildVerificationPack } from '../lib/verification.ts'
import { useWorkflow } from '../lib/workflow.tsx'

export function TextPage() {
  const navigate = useNavigate()
  const {
    builtinVerificationPack,
    effectiveVerificationPack,
    mode,
    resetAiProgress,
    setSourceLanguage,
    setVerificationPack,
    sourceAsset,
    sourceLanguage,
    sourceText,
    verificationPack,
    buildWordsFromCurrentText,
    setCards,
    setPageContext,
    setSourceText,
    setWords,
  } = useWorkflow()
  const [packError, setPackError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handlePack(file: File) {
    try {
      const rawText = await file.text()
      const pack = buildVerificationPack(rawText, file.name)
      setVerificationPack(pack)
      setPackError('')
    } catch (caught) {
      setPackError(caught instanceof Error ? caught.message : 'Could not read the verification pack.')
    }
  }

  function handleTextChange(value: string) {
    setSourceText(value)
    setWords([])
    setCards([])
    setPageContext('')
    resetAiProgress()
  }

  async function goNext() {
    setBusy(true)

    try {
      const nextWords = await buildWordsFromCurrentText()
      setWords(nextWords)
      setCards([])
      setPageContext('')
      resetAiProgress()
      navigate('/words')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="page-card">
      <div className="page-head">
        <p className="eyebrow">Step 3</p>
        <h2>Text</h2>
        <p className="subtle">
          {mode === 'ocr'
            ? 'Review the transcription here before extracting unique words.'
            : 'Paste or type the text here.'}
        </p>
      </div>

      {sourceAsset?.dataUrl && mode === 'ocr' && (
        <div className="preview-card compact">
          <img src={sourceAsset.dataUrl} alt={`Source ${sourceAsset.fileName}`} />
        </div>
      )}

      <div className="status-grid">
        {builtinVerificationPack && (
          <div className="status-box">
            <strong>Built-in dictionary</strong>
            <span>{builtinVerificationPack.knownWords?.size ?? 0} known words are available.</span>
          </div>
        )}
        {verificationPack && (
          <div className="status-box">
            <strong>Extra verification pack</strong>
            <span>
              {verificationPack.sourceLabel}. Glossary entries: {Object.keys(verificationPack.glossary).length}.
            </span>
          </div>
        )}
      </div>

      <div className="form-grid">
        <label className="field">
          <span>Source language</span>
          <select
            value={sourceLanguage}
            onChange={(event) => {
              setSourceLanguage(event.target.value as 'en' | 'de' | 'ru')
              resetAiProgress()
            }}
          >
            <option value="en">English</option>
            <option value="de">German</option>
            <option value="ru">Russian</option>
          </select>
        </label>
        <div className="status-box">
          <strong>Cards</strong>
          <span>The cards step fills definitions, examples, and Russian translations.</span>
        </div>
      </div>

      <label className="field">
        <span>Source text</span>
        <textarea
          rows={15}
          value={sourceText}
          placeholder="Paste the text here or go back to OCR first."
          onChange={(event) => handleTextChange(event.target.value)}
        />
      </label>

      <FindReplacePanel text={sourceText} onChange={handleTextChange} />

      <label className="field">
        <span>Optional glossary / verification pack</span>
        <input
          type="file"
          accept=".txt,.tsv,.csv,.json"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) {
              void handlePack(file)
            }
          }}
        />
      </label>

      {effectiveVerificationPack && (
        <div className="status-box">
          <strong>Verification coverage</strong>
          <span>
            Known words: {effectiveVerificationPack.knownWords?.size ?? 0}. Weighted entries:{' '}
            {Object.keys(effectiveVerificationPack.tokenFrequency).length}.
          </span>
        </div>
      )}

      {packError && <p className="error-text">{packError}</p>}

      <div className="action-row">
        <button className="ghost-button" type="button" onClick={() => navigate(mode === 'ocr' ? '/ocr' : '/')}>
          Back
        </button>
        <button className="primary-button" type="button" onClick={() => void goNext()} disabled={!sourceText.trim() || busy}>
          {busy ? 'Preparing words...' : 'Continue to words'}
        </button>
      </div>
    </section>
  )
}
