import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages menyajikan situs di bawah /tni-activities/, sedangkan Vercel di akar domain (/).
// Base hanya dikunci ke /tni-activities/ saat build berjalan di GitHub Actions (bukan di Vercel).
const isGitHubPages = process.env.GITHUB_ACTIONS === 'true' && !process.env.VERCEL

export default defineConfig({
  base: isGitHubPages ? '/tni-activities/' : '/',
  plugins: [react()],
})
