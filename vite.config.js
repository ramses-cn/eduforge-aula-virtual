import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

function copyDatabasePlugin() {
  return {
    name: 'copy-static-public-assets',
    closeBundle() {
      const destDir = path.resolve(process.cwd(), 'dist');
      if (!fs.existsSync(destDir)) return;
      ['database.json', 'favicon.svg', 'manifest.webmanifest'].forEach(file => {
        const src = path.resolve(process.cwd(), file);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(destDir, file));
      });
    }
  };
}

export default defineConfig({
  server: {
    host: '::',
    port: 8080,
  },
  build: {
    outDir: 'dist',
  },
  plugins: [copyDatabasePlugin()],
});
