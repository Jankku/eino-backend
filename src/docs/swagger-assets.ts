import path from 'node:path';
import type { RequestHandler } from 'express';
import css from 'swagger-ui-dist/swagger-ui.css' with { type: 'file' };
import bundle from 'swagger-ui-dist/swagger-ui-bundle.js' with { type: 'file' };
import preset from 'swagger-ui-dist/swagger-ui-standalone-preset.js' with { type: 'file' };

// Read through Bun.file, which also reads files embedded in a compiled executable.
const load = async (file: string) => Buffer.from(await Bun.file(file).bytes());

const assets = new Map([
  ['/swagger-ui.css', await load(css)],
  ['/swagger-ui-bundle.js', await load(bundle)],
  ['/swagger-ui-standalone-preset.js', await load(preset)],
]);

// Serves the Swagger UI files that swagger-ui-express would otherwise read from disk.
export const serveSwaggerAssets: RequestHandler = (req, res, next) => {
  // The page links its files relatively, so they only resolve under /docs/, like
  // express.static redirects to.
  const url = new URL(req.originalUrl, 'http://localhost');
  if (req.path === '/' && !url.pathname.endsWith('/')) {
    res.redirect(301, `${url.pathname}/${url.search}`);
    return;
  }
  const asset = assets.get(req.path);
  if (!asset) {
    next();
    return;
  }
  res.type(path.extname(req.path)).set('Cache-Control', 'public, max-age=86400').send(asset);
};
