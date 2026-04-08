import { render, screen } from '@testing-library/react'
import App from './App.tsx'

describe('App', () => {
  it('renders the start page with mode selection', () => {
    render(<App />)

    expect(screen.getByText('Choose the workflow mode')).toBeInTheDocument()
    expect(screen.getByText('Required API setup')).toBeInTheDocument()
    expect(screen.getByLabelText('OpenRouter API key')).toBeInTheDocument()
    expect(screen.getByText('Work without OCR')).toBeInTheDocument()
  })
})
