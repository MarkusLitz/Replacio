import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

async function buildExtensionScripts() {
  // 1. Build Content Script as a self-contained IIFE bundle (required for MV3 content_scripts)
  await build({
    configFile: false,
    publicDir: false,
    build: {
      outDir: resolve(rootDir, 'dist'),
      emptyOutDir: false,
      target: 'es2022',
      lib: {
        entry: resolve(rootDir, 'src/content/index.ts'),
        name: 'ReplacioContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  // 2. Build Background Service Worker as a self-contained ES module
  await build({
    configFile: false,
    publicDir: false,
    build: {
      outDir: resolve(rootDir, 'dist'),
      emptyOutDir: false,
      target: 'es2022',
      lib: {
        entry: resolve(rootDir, 'src/background/index.ts'),
        formats: ['es'],
        fileName: () => 'background.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });
}

buildExtensionScripts().catch((err) => {
  console.error('Failed to build extension scripts:', err);
  process.exit(1);
});
