import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { SponsorPage } from './SponsorHub'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {new URLSearchParams(window.location.search).get('sponsors') === '1' ? <SponsorPage /> : <App />}
  </StrictMode>,
)
