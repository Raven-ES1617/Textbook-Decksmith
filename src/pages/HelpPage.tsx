import { useNavigate } from 'react-router-dom'
import { helpArticles } from '../data/help.ts'

export function HelpPage() {
  const navigate = useNavigate()

  return (
    <section className="page-card">
      <div className="page-head">
        <p className="eyebrow">Help</p>
        <h2>How to use the app</h2>
        <p className="subtle">This page keeps the manual, troubleshooting notes, and the Quizlet handoff instructions in one place.</p>
      </div>

      <div className="article-grid">
        {helpArticles.map((article) => (
          <article className="article-card" key={article.id}>
            <h3>{article.title}</h3>
            <p>{article.intro}</p>
            <ul className="compact-list">
              {article.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
            {article.links && (
              <div className="inline-links">
                {article.links.map((link) => (
                  <a key={link.url} href={link.url} target="_blank" rel="noreferrer" title={link.description}>
                    {link.label}
                  </a>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>

      <div className="action-row">
        <button className="ghost-button" type="button" onClick={() => navigate(-1)}>
          Back
        </button>
      </div>
    </section>
  )
}
