import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/dm-mono/400.css'
import '@fontsource/dm-mono/500.css'
import './index.css'
import App from './App.tsx'
import { loadGuitar } from './lib/audio/recordings'
import { tidyRecordings } from './lib/recordings'
import { ensureSong, moveNotebookIn } from './lib/songs'
import { loadUserChords } from './lib/userChords'

/**
 * Before the first screen: your own chord types (so a chord of yours opens straight back), then the
 * old notebook copied into songs (once), and a song to write in.
 */
async function begin() {
  await loadUserChords()
  try {
    await moveNotebookIn()
    await ensureSong()
    await tidyRecordings()
  } catch (e) {
    console.error('Songs could not be opened', e)
  }
}

void begin().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)

void loadGuitar()
