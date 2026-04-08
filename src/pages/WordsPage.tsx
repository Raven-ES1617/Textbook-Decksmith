import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getWordSurface } from '../lib/parser.ts'
import { useWorkflow } from '../lib/workflow.tsx'

export function WordsPage() {
  const navigate = useNavigate()
  const {
    buildWordsFromCurrentText,
    resetAiProgress,
    setCards,
    setPageContext,
    setWords,
    sourceText,
    words,
  } = useWorkflow()

  useEffect(() => {
    let alive = true

    if (!words.length && sourceText.trim()) {
      void buildWordsFromCurrentText().then((nextWords) => {
        if (alive) {
          setWords(nextWords)
        }
      })
    }

    return () => {
      alive = false
    }
  }, [buildWordsFromCurrentText, setWords, sourceText, words.length])

  function updateWords(nextWords: typeof words) {
    setWords(nextWords)
    setCards([])
    setPageContext('')
    resetAiProgress()
  }

  function toggleWord(id: string) {
    updateWords(
      words.map((word) =>
        word.id === id
          ? {
              ...word,
              selected: !word.selected,
            }
          : word,
      ),
    )
  }

  function setReplacementChoice(id: string, replacementChoice: string) {
    updateWords(
      words.map((word) =>
        word.id === id
          ? {
              ...word,
              replacementChoice,
            }
          : word,
      ),
    )
  }

  function bulkSelect(selected: boolean) {
    updateWords(words.map((word) => ({ ...word, selected })))
  }

  function goNext() {
    setCards([])
    setPageContext('')
    resetAiProgress()
    navigate('/cards')
  }

  if (!sourceText.trim()) {
    return (
      <section className="page-card">
        <div className="page-head">
          <p className="eyebrow">Words</p>
          <h2>Text is still empty</h2>
          <p className="subtle">Go back to the text step and add or correct the source text first.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="page-card">
      <div className="page-head">
        <p className="eyebrow">Step 4</p>
        <h2>Unique words</h2>
        <p className="subtle">
          Cards are built from unique words, sorted alphabetically. Everything is unchecked by default, and OCR replacements stay opt-in.
        </p>
      </div>

      <div className="action-row">
        <button className="secondary-button" type="button" onClick={() => bulkSelect(true)} disabled={!words.length}>
          Select all
        </button>
        <button className="secondary-button" type="button" onClick={() => bulkSelect(false)} disabled={!words.length}>
          Clear all
        </button>
      </div>

      <div className="status-box">
        <strong>{words.filter((word) => word.selected).length}</strong>
        <span>selected for Quizlet out of {words.length} unique words</span>
      </div>

      <div className="word-list">
        {words.map((word) => (
          <article className="word-card rich-word-card" key={word.id}>
            <input type="checkbox" checked={word.selected} onChange={() => toggleWord(word.id)} />
            <div className="word-card-body">
              <div className="word-card-head">
                <strong>{word.word}</strong>
                <span>Occurs {word.occurrences} time(s)</span>
              </div>
              <p>{word.context}</p>

              <label className="field">
                <span>Custom replacement for export</span>
                <input
                  value={word.replacementChoice}
                  placeholder="Leave empty to keep the original word"
                  onChange={(event) => setReplacementChoice(word.id, event.target.value)}
                />
              </label>

              {word.suggestions.length > 0 && (
                <div className="field">
                  <span>Top OCR suggestions</span>
                  <div className="suggestion-list">
                    <button
                      className={!word.replacementChoice ? 'secondary-button suggestion-active' : 'secondary-button'}
                      type="button"
                      onClick={() => setReplacementChoice(word.id, '')}
                    >
                      Keep original
                    </button>
                    {word.suggestions.map((suggestion) => (
                      <button
                        key={suggestion.candidate}
                        className={
                          word.replacementChoice === suggestion.candidate
                            ? 'secondary-button suggestion-active'
                            : 'secondary-button'
                        }
                        type="button"
                        onClick={() => setReplacementChoice(word.id, suggestion.candidate)}
                      >
                        {suggestion.candidate}
                        <small>{suggestion.reason}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="word-meta">
                <span>Will export as: {getWordSurface(word)}</span>
                <span>You can type any custom replacement or pick one of the OCR suggestions below.</span>
                {word.suggestions[0] && <span>Top guess: {word.suggestions[0].reason}</span>}
                {word.translationRu && <span>Translation: {word.translationRu}</span>}
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="action-row">
        <button className="ghost-button" type="button" onClick={() => navigate('/text')}>
          Back
        </button>
        <button className="primary-button" type="button" onClick={goNext} disabled={!words.some((word) => word.selected)}>
          Continue to cards
        </button>
      </div>
    </section>
  )
}
