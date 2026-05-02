import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // During local dev, proxy /api to a local Express-like server isn't needed
      // because Vercel CLI handles it. If running plain `npm run dev`,
      // the app will call /api/odds which Vercel CLI serves automatically.
    }
  }
})
