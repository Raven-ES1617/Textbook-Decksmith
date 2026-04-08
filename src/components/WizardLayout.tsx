import { NavLink, Outlet } from 'react-router-dom'
import type { WizardStep } from '../lib/models.ts'
import { useWorkflow } from '../lib/workflow.tsx'

const steps: Array<{ id: WizardStep; label: string; path: string }> = [
  { id: 'mode', label: 'Mode', path: '/' },
  { id: 'ocr', label: 'OCR', path: '/ocr' },
  { id: 'text', label: 'Text', path: '/text' },
  { id: 'words', label: 'Words', path: '/words' },
  { id: 'cards', label: 'Cards', path: '/cards' },
  { id: 'export', label: 'Export', path: '/export' },
]

export function WizardLayout() {
  const { mode, resetFlow } = useWorkflow()

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Local OCR and Quizlet export</p>
          <h1>Textbook Decksmith</h1>
          <p className="subtle">
            Current mode:{' '}
            {mode === 'ocr' ? 'OCR' : mode === 'manual' ? 'manual text' : 'not selected yet'}.
          </p>
        </div>
        <div className="topbar-actions">
          <NavLink className="ghost-link" to="/help">
            Help
          </NavLink>
          <button className="ghost-button" type="button" onClick={resetFlow}>
            Reset
          </button>
        </div>
      </header>

      <nav className="stepper" aria-label="Application steps">
        {steps.map((step) => (
          <NavLink
            key={step.id}
            to={step.path}
            end={step.path === '/'}
            className={({ isActive }) => `step-link ${isActive ? 'active' : ''}`}
          >
            {step.label}
          </NavLink>
        ))}
      </nav>

      <main className="page-shell">
        <Outlet />
      </main>
    </div>
  )
}
