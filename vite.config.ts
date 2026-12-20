import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the built site works on GitHub Pages under /guitar-chords/.
  base: './',
})
