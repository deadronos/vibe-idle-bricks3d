import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const isGitHubPages = !!repoName;

const enableCoop = !!process.env.VITE_ENABLE_COOP;

export default defineConfig({
  // When running in GitHub Actions for Pages, automatically set the base
  // so assets are referenced under /<repo>/ instead of the domain root.
  base: isGitHubPages ? `/${repoName}/` : '/',
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'three-core',
              test: /node_modules[\\/]three[\\/]build[\\/]three\.core\.js$/,
              priority: 20,
              maxSize: 450 * 1024,
              includeDependenciesRecursively: false,
            },
            {
              name: 'three-renderer',
              test: /node_modules[\\/]three[\\/]build[\\/]three\.module\.js$/,
              priority: 20,
              maxSize: 450 * 1024,
              includeDependenciesRecursively: false,
            },
            {
              name: 'r3f-vendor',
              test: /node_modules[\\/]@react-three[\\/](fiber|drei)[\\/]/,
              priority: 20,
              maxSize: 450 * 1024,
              includeDependenciesRecursively: false,
            },
            {
              name: 'postprocessing-vendor',
              test: /node_modules[\\/]@react-three[\\/]postprocessing[\\/]/,
              priority: 20,
              maxSize: 450 * 1024,
              includeDependenciesRecursively: false,
            },
            {
              // The compat package embeds its WASM as base64 in this single module.
              name: 'rapier',
              test: /node_modules[\\/]@dimforge[\\/]rapier3d-compat[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
  // Ensure WASM assets from dependencies are included by Vite when building/tests
  assetsInclude: ['**/*.wasm'],
  // Optional: enable Cross-Origin-Opener-Policy / Cross-Origin-Embedder-Policy
  // headers for local development so SharedArrayBuffer (and WASM threads)
  // can be tested. Toggle by setting VITE_ENABLE_COOP=1 in your environment.
  ...(enableCoop
    ? {
        server: {
          headers: {
            'Cross-Origin-Embedder-Policy': 'require-corp',
            'Cross-Origin-Opener-Policy': 'same-origin',
          },
        },
      }
    : {}),
  test: {
    globals: true,
    watch: false,
    environment: 'jsdom',
    include: [
      'tests/**/*.{test,spec}.{js,ts,jsx,tsx}',
      'src/test/**/*.{test,spec}.{js,ts,jsx,tsx}',
    ],
    setupFiles: ['./tests/setup.ts', './src/test/setup.ts'],
  },
});
