import { HashRouter, Route, Routes } from 'react-router-dom'
import { WizardLayout } from './components/WizardLayout.tsx'
import { WorkflowProvider } from './lib/workflow.tsx'
import { CardsPage } from './pages/CardsPage.tsx'
import { ExportPage } from './pages/ExportPage.tsx'
import { HelpPage } from './pages/HelpPage.tsx'
import { OcrPage } from './pages/OcrPage.tsx'
import { StartPage } from './pages/StartPage.tsx'
import { TextPage } from './pages/TextPage.tsx'
import { WordsPage } from './pages/WordsPage.tsx'

function App() {
  return (
    <WorkflowProvider>
      <HashRouter>
        <Routes>
          <Route element={<WizardLayout />}>
            <Route path="/" element={<StartPage />} />
            <Route path="/ocr" element={<OcrPage />} />
            <Route path="/text" element={<TextPage />} />
            <Route path="/words" element={<WordsPage />} />
            <Route path="/cards" element={<CardsPage />} />
            <Route path="/export" element={<ExportPage />} />
            <Route path="/help" element={<HelpPage />} />
          </Route>
        </Routes>
      </HashRouter>
    </WorkflowProvider>
  )
}

export default App
