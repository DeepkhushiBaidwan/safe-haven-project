import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// No web fonts: the system font loads instantly and makes no third-party requests.
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
