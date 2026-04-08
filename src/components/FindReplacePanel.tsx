import { useState } from 'react'

interface FindReplacePanelProps {
  text: string
  onChange: (value: string) => void
  title?: string
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function FindReplacePanel({
  text,
  onChange,
  title = 'Find and replace',
}: FindReplacePanelProps) {
  const [findValue, setFindValue] = useState('')
  const [replaceValue, setReplaceValue] = useState('')
  const matchCount = !findValue.trim()
    ? 0
    : text.match(new RegExp(escapeRegex(findValue), 'g'))?.length ?? 0

  function replaceFirst() {
    if (!findValue) {
      return
    }

    onChange(text.replace(findValue, replaceValue))
  }

  function replaceAll() {
    if (!findValue) {
      return
    }

    onChange(text.replace(new RegExp(escapeRegex(findValue), 'g'), replaceValue))
  }

  return (
    <div className="find-replace">
      <div className="find-replace-head">
        <strong>{title}</strong>
        <span>{matchCount} matches</span>
      </div>
      <div className="find-replace-grid">
        <label className="field">
          <span>Find</span>
          <input value={findValue} onChange={(event) => setFindValue(event.target.value)} />
        </label>
        <label className="field">
          <span>Replace with</span>
          <input value={replaceValue} onChange={(event) => setReplaceValue(event.target.value)} />
        </label>
      </div>
      <div className="action-row">
        <button className="secondary-button" type="button" onClick={replaceFirst} disabled={!findValue}>
          Replace first
        </button>
        <button className="secondary-button" type="button" onClick={replaceAll} disabled={!findValue}>
          Replace all
        </button>
      </div>
    </div>
  )
}
