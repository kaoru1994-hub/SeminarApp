/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173 },
  // Firebase の部品（約620KB）と、出力画面だけが使うPDF作成の部品（約410KB）が大きいため、警告の基準を上げる
  build: { chunkSizeWarningLimit: 700 },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
