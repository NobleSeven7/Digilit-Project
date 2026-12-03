// Entry point: this is the first file the browser runs.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Fonts are bundled with the app (not loaded from the internet), so they work offline.
// Bricolage Grotesque for headings, Geist for text (both variable fonts).
import '@fontsource-variable/bricolage-grotesque/wght.css'
import '@fontsource-variable/geist/wght.css'
// Pickup and delivery codes only (DESIGN.md > Typography).
import '@fontsource/jetbrains-mono/600.css'

import './index.css'
import './lib/posthog.js'
import App from './App.jsx'

// Lets the app be installed on a phone and open without internet (public/sw.js).
// Only in the built site: while developing, saved copies would hide changes.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Not supported here (for example a private window): the site still works.
    })
  })
}

// Find the <div id="root"> in index.html and draw the App inside it.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
