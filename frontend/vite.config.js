import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

if (process.env.VERCEL_ENV === 'production') {
  const api = process.env.VITE_API_URL
  if (!URL.canParse(api) || new URL(api).origin !== api || !api.startsWith('https://')) {
    throw new Error('Set VITE_API_URL to the exact HTTPS API origin.')
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
})
