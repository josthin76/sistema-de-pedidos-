import { copyFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

function adminRouteEntry(): Plugin {
  let outputDirectory = resolve('dist')
  return {
    name: 'admin-static-route-entry',
    apply: 'build',
    configResolved(config) {
      outputDirectory = resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      const adminDirectory = resolve(outputDirectory, 'admin')
      await mkdir(adminDirectory, { recursive: true })
      await copyFile(resolve(outputDirectory, 'index.html'), resolve(adminDirectory, 'index.html'))
    },
  }
}

export default defineConfig({
  plugins: [react(), adminRouteEntry()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) return 'react-vendor'
          if (id.includes('/@supabase/')) return 'supabase-vendor'
        },
      },
    },
  },
})
