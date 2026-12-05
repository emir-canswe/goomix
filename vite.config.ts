import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths so the bundle also works from the native app's file system.
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
  },
  server: {
    port: 5173,
  },
});
