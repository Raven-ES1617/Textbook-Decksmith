import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { QUIZLET_CARD_SEPARATOR, buildQuizletTsv, copyTextToClipboard, downloadTsv } from '../lib/export.ts'
import { defaultQuizletProfile } from '../lib/models.ts'
import { useWorkflow } from '../lib/workflow.tsx'

export function ExportPage() {
  const navigate = useNavigate()
  const { cards, quizletProfile, setQuizletProfile } = useWorkflow()
  const [copyStatus, setCopyStatus] = useState('')
  const exportText = buildQuizletTsv(cards)

  async function copyTsv() {
    const ok = await copyTextToClipboard(exportText)
    setCopyStatus(ok ? 'Quizlet import text copied to clipboard.' : 'Could not copy the Quizlet import text.')
  }

  if (!cards.length) {
    return (
      <section className="page-card">
        <div className="page-head">
          <p className="eyebrow">Export</p>
          <h2>No cards to export yet</h2>
          <p className="subtle">Go back to the card editor and build the Quizlet payload first.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="page-card">
      <div className="page-head">
        <p className="eyebrow">Step 6</p>
        <h2>Export to Quizlet</h2>
        <p className="subtle">Copy the import text and open Quizlet import in the same browser profile.</p>
      </div>

      <div className="status-box">
        <strong>{cards.length}</strong>
        <span>cards are ready for export.</span>
      </div>

      <div className="form-grid">
        <label className="field">
          <span>Import URL</span>
          <input
            value={quizletProfile.importUrl}
            onChange={(event) => setQuizletProfile({ ...quizletProfile, importUrl: event.target.value })}
          />
        </label>
        <label className="field">
          <span>Login URL</span>
          <input
            value={quizletProfile.loginUrl}
            onChange={(event) => setQuizletProfile({ ...quizletProfile, loginUrl: event.target.value })}
          />
        </label>
      </div>

      <div className="manual-card">
        <strong>How to import into Quizlet</strong>
        <ol>
          <li>Open Quizlet login in this browser profile and sign in.</li>
          <li>Click `Open quizlet.new` below.</li>
          <li>Copy the import text and paste it into Quizlet import.</li>
          <li>Set `Tab` between term and definition.</li>
          <li>Set `Semicolon` between cards.</li>
          <li>Create the set.</li>
        </ol>
      </div>

      <div className="action-row">
        <button className="ghost-button" type="button" onClick={() => navigate('/cards')}>
          Back
        </button>
        <button className="primary-button" type="button" onClick={() => void copyTsv()} disabled={!exportText.trim()}>
          Copy import text
        </button>
        <button className="secondary-button" type="button" onClick={() => downloadTsv(exportText)} disabled={!exportText.trim()}>
          Download TSV
        </button>
        <a className="ghost-link" href={quizletProfile.loginUrl || defaultQuizletProfile.loginUrl} target="_blank" rel="noreferrer">
          Open Quizlet login
        </a>
        <a className="ghost-link" href={quizletProfile.importUrl || defaultQuizletProfile.importUrl} target="_blank" rel="noreferrer">
          Open quizlet.new
        </a>
      </div>

      {copyStatus && (
        <div className="status-box">
          <span>{copyStatus}</span>
        </div>
      )}

      <div className="status-box">
        <strong>Recommended Quizlet import settings</strong>
        <span>
          Between term and definition: <code>Tab</code>. Between cards: <code>Semicolon</code>. Card terminator used by the app:{' '}
          <code>{QUIZLET_CARD_SEPARATOR}</code>
          .
        </span>
      </div>

      <label className="field">
        <span>Quizlet import text</span>
        <textarea rows={12} readOnly value={exportText} />
      </label>
    </section>
  )
}
