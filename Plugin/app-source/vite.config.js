import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
export default defineConfig({ plugins: [react()], base: './', resolve: { alias: { '@': path.resolve('src') } }, build: { outDir: '../cool-zone-attendance/assets', emptyOutDir: true, rollupOptions: { input: 'src/main.jsx', output: { entryFileNames: 'app.js', assetFileNames: 'app.[ext]', chunkFileNames: '[name]-[hash].js' } } } });
