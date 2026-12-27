import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const resetToken = new URLSearchParams(location.hash.slice(1)).get('reset')
if (resetToken) history.replaceState(null, '', '/login')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App resetToken={resetToken} startPath={location.pathname} />
  </StrictMode>,
)
