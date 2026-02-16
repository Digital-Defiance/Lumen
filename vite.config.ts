import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Force ESM builds — CJS builds depend on @swc/helpers which is not installed
      '@digitaldefiance/branded-interface': path.resolve(
        'node_modules/@digitaldefiance/branded-interface/dist/esm/index.js'
      ),
      '@digitaldefiance/branded-enum': path.resolve(
        'node_modules/@digitaldefiance/branded-enum/dist/esm/index.js'
      ),
    },
  },
  optimizeDeps: {
    noDiscovery: true,
    holdUntilCrawlEnd: false,
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react-is',
      'hoist-non-react-statics',
      'prop-types',
      '@emotion/react',
      '@emotion/styled',
      '@emotion/cache',
      '@emotion/utils',
      '@emotion/serialize',
      '@emotion/sheet',
      '@emotion/weak-memoize',
      '@emotion/memoize',
      '@emotion/hash',
      '@emotion/unitless',
      '@mui/material',
      '@mui/icons-material',
      '@mui/system',
      '@mui/base',
      '@mui/utils',
      '@mui/styled-engine',
      '@capacitor/core',
      '@capacitor/preferences',
      '@digitaldefiance/i18n-lib',
      '@digitaldefiance/express-suite-react-components',
      'react-router-dom',
    ],
    esbuildOptions: {},
  },
})
