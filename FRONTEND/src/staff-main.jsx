import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './staff.css'
import App from './pages/staff/App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
