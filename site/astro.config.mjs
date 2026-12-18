import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'

const backendTarget = process.env.NEWAPI_ORIGIN || 'http://127.0.0.1:3000'

export default defineConfig({
  output: 'static',
  integrations: [react()],
  build: {
    assets: '_astro',
  },
  vite: {
    plugins: [tailwindcss()],
    server: {
      proxy: {
        '/api': { target: backendTarget, changeOrigin: true },
        '/v1': { target: backendTarget, changeOrigin: true },
        '/v1beta': { target: backendTarget, changeOrigin: true },
        '/pg': { target: backendTarget, changeOrigin: true },
        '/mj': { target: backendTarget, changeOrigin: true },
      },
    },
  },
})
