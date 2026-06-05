import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // Enables Testing Library's automatic DOM cleanup between tests (it hooks
    // the global afterEach). Tests still import describe/it/expect explicitly.
    globals: true,
    // Theory tests are pure Node; component tests opt into jsdom per-file with
    // a `// @vitest-environment jsdom` docblock, so the default stays fast.
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      // Entry point and test scaffolding carry no logic worth covering.
      exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
    },
  },
})
