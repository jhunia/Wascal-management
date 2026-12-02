import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// Vite = the dev server + build tool. Docs: https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Makes the app installable on phones/laptops ("Add to Home Screen") and cache-able offline.
    VitePWA({
      registerType: 'autoUpdate',
      // never answer /api/… addresses with the cached app page
      workbox: { navigateFallbackDenylist: [/^\/api\//] },
      includeAssets: ['favicon.png', 'wascal-logo.png'],
      manifest: {
        name: 'WASCAL Project Tracker',
        short_name: 'WASCAL Tracker',
        description: 'Projects, deliverables and deadlines across WASCAL.',
        theme_color: '#f7f3ec',
        background_color: '#f4f6f9',
        display: 'standalone',
        start_url: '/',
        icons: [{ src: 'favicon.png', sizes: '64x64', type: 'image/png' }],
      },
    }),
  ],
  resolve: {
    // Lets you write `import { Button } from '@/ui'` instead of '../../../ui'.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // The API server runs on 5190; the browser calls /api/… on this same address
  // and Vite forwards it, so there are no cross-site (CORS) issues.
  server: { port: 5180, proxy: { '/api': 'http://127.0.0.1:5190' } },
  preview: { port: 5180, proxy: { '/api': 'http://127.0.0.1:5190' } },
});
