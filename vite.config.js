import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // GitHub Pages hosts this project under /tni-activities/.
  // Keep production asset URLs rooted at the project path.
  base: '/tni-activities/',
  plugins: [react()],
})
