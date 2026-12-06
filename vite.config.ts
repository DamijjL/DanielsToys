import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'xlsx-and-ibb-middleware',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            const rawUrl = req.url || '';
            const [urlPath, queryString = ''] = rawUrl.split('?');

            if (urlPath.endsWith('.xlsx')) {
              const filename = path.basename(urlPath).replace(/[^a-zA-Z0-9._-]/g, '');
              res.setHeader(
                'Content-Type',
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              );
              res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
              next();
              return;
            }

            if (urlPath === '/api/resolve-ibb') {
              if (req.method !== 'GET') {
                res.statusCode = 405;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({error: 'Method not allowed'}));
                return;
              }
              const params = new URLSearchParams(queryString);
              const code = (params.get('code') || '').trim();
              if (!/^[a-zA-Z0-9]{4,16}$/.test(code)) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({error: 'Invalid ImgBB code'}));
                return;
              }
              try {
                const upstream = await fetch(`https://ibb.co/${code}`, {
                  headers: {'User-Agent': 'DanielsToys-ImageResolver/1.0'},
                  signal: AbortSignal.timeout(8000),
                });
                if (!upstream.ok) {
                  res.statusCode = 404;
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                  res.end(JSON.stringify({directUrl: null}));
                  return;
                }
                const html = await upstream.text();
                const ogMatch =
                  /<meta\s+property=["']og:image["']\s+content=["'](https:\/\/i\.ibb\.co\/[^"']+)["']/i.exec(
                    html,
                  ) ??
                  /<link\s+rel=["']image_src["']\s+href=["'](https:\/\/i\.ibb\.co\/[^"']+)["']/i.exec(
                    html,
                  );
                const candidate = ogMatch ? ogMatch[1].trim() : null;
                const safeDirectUrl =
                  candidate &&
                  candidate.length <= 500 &&
                  /^https:\/\/i\.ibb\.co\/[a-zA-Z0-9._~/%+-]+$/.test(candidate)
                    ? candidate
                    : null;
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.setHeader('Cache-Control', 'public, max-age=86400');
                res.end(JSON.stringify({directUrl: safeDirectUrl}));
              } catch {
                res.statusCode = 502;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({directUrl: null}));
              }
              return;
            }

            next();
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use(async (req, res, next) => {
            const rawUrl = req.url || '';
            const [urlPath, queryString = ''] = rawUrl.split('?');

            if (urlPath.endsWith('.xlsx')) {
              const filename = path.basename(urlPath).replace(/[^a-zA-Z0-9._-]/g, '');
              res.setHeader(
                'Content-Type',
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              );
              res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
              next();
              return;
            }

            if (urlPath === '/api/resolve-ibb' && req.method === 'GET') {
              const params = new URLSearchParams(queryString);
              const code = (params.get('code') || '').trim();
              if (!/^[a-zA-Z0-9]{4,16}$/.test(code)) {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({error: 'Invalid ImgBB code'}));
                return;
              }
              try {
                const upstream = await fetch(`https://ibb.co/${code}`, {
                  headers: {'User-Agent': 'DanielsToys-ImageResolver/1.0'},
                  signal: AbortSignal.timeout(8000),
                });
                const html = upstream.ok ? await upstream.text() : '';
                const ogMatch =
                  /<meta\s+property=["']og:image["']\s+content=["'](https:\/\/i\.ibb\.co\/[^"']+)["']/i.exec(
                    html,
                  );
                const candidate = ogMatch ? ogMatch[1].trim() : null;
                const safeDirectUrl =
                  candidate &&
                  candidate.length <= 500 &&
                  /^https:\/\/i\.ibb\.co\/[a-zA-Z0-9._~/%+-]+$/.test(candidate)
                    ? candidate
                    : null;
                res.statusCode = 200;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.setHeader('Cache-Control', 'public, max-age=86400');
                res.end(JSON.stringify({directUrl: safeDirectUrl}));
              } catch {
                res.statusCode = 502;
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.end(JSON.stringify({directUrl: null}));
              }
              return;
            }

            next();
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
