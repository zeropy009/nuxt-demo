import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      // Khớp alias #shared của Nuxt để unit test import được code trong shared/
      '#shared': fileURLToPath(new URL('./shared', import.meta.url))
    }
  },
  test: {
    // Chỉ chạy unit test trong thư mục test/ (E2E của Playwright nằm ở e2e/)
    include: ['test/**/*.{test,spec}.ts'],
    environment: 'node'
  }
})
