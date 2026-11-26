import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

function copyDatabasePlugin() {
  return {
    name: 'copy-database-json',
    closeBundle() {
      const src = path.resolve(process.cwd(), 'database.json');
      const destDir = path.resolve(process.cwd(), 'dist');
      if (fs.existsSync(src) && fs.existsSync(destDir)) {
        fs.copyFileSync(src, path.join(destDir, 'database.json'));
      }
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
