import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './', // relative, so the build works under any GitHub Pages path
  plugins: [react()],
  test: { include: ['tests/**/*.test.ts'] },
})
