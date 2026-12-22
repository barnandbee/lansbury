import { defineConfig } from 'vite';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';

const DATA_DIR = resolve(import.meta.dirname, 'data');

/**
 * The CSVs live in /data (not /public) so they're easy to find and replace.
 * This plugin serves them in dev and copies them into the build as-is, so the
 * site always reads whatever CSVs are in the repo at build time. Past seasons sit in folders.
 */
function leagueData() {
  return {
    name: 'league-data',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url || '').split('?')[0]);
        const m = url.match(/\/data\/((?:[\w-]+\/)?[^/]+\.csv)$/);
        if (!m) return next();
        const file = resolve(DATA_DIR, m[1]);
        if (!file.startsWith(DATA_DIR) || !existsSync(file)) {
          res.statusCode = 404;
          return res.end('Not found');
        }
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      if (!existsSync(DATA_DIR)) return;
      for (const name of readdirSync(DATA_DIR, { recursive: true })) {
        if (extname(name) !== '.csv') continue;
        this.emitFile({ type: 'asset', fileName: `data/${name.replaceAll('\\', '/')}`, source: readFileSync(resolve(DATA_DIR, name)) });
      }
    },
  };
}

export default defineConfig({
  // Relative base: works at https://<user>.github.io/<repo>/ and anywhere else.
  base: './',
  plugins: [leagueData()],
  test: {
    include: ['tests/**/*.test.js'],
  },
});
