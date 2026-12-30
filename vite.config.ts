import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

const rootDir = import.meta.dirname;

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Automatically syncs every web production build (dist/) into Capacitor Android's
      // web assets directory so Web and Android stay 100% synchronized automatically.
      {
        name: 'auto-sync-capacitor-android',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(rootDir, 'dist');
          const androidAssetsDir = path.resolve(rootDir, 'android/app/src/main/assets');
          const androidPublicDir = path.resolve(androidAssetsDir, 'public');
          if (!fs.existsSync(distDir) || !fs.existsSync(androidAssetsDir)) {
            return;
          }

          // Preserve Capacitor's stub files if present, wipe stale hashed assets
          const preserveFiles = ['cordova.js', 'cordova_plugins.js'];
          const preserved = new Map<string, Buffer>();
          for (const file of preserveFiles) {
            const p = path.join(androidPublicDir, file);
            if (fs.existsSync(p)) {
              preserved.set(file, fs.readFileSync(p));
            }
          }

          fs.rmSync(androidPublicDir, { recursive: true, force: true });
          fs.cpSync(distDir, androidPublicDir, { recursive: true, force: true });

          for (const [file, content] of preserved.entries()) {
            const target = path.join(androidPublicDir, file);
            if (!fs.existsSync(target)) {
              fs.writeFileSync(target, content);
            }
          }

          console.log('[auto-sync] Synced dist/ -> android/app/src/main/assets/public/');
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': rootDir,
      },
    },
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 750,
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
