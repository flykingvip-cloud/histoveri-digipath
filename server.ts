import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createOpenBotRouter } from './src/server/routes/openbot-routes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PLUGIN_ID = 'histoveri-digipath';
const PLUGIN_VERSION = '0.2.0-poc';

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (args[i].startsWith('--port=')) {
      const parsed = Number(args[i].slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  if (process.env.NODE_ENV === 'production' && process.env.PLUGIN_PORT) {
    const parsed = Number(process.env.PLUGIN_PORT);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  return 3000;
}

function buildFrameAncestorsCsp(): string {
  const raw = process.env.OPENBOT_TRUSTED_ORIGINS ?? 'https://www.openbot.love';
  const origins = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '*' && /^https?:\/\/[^\s;,'"]+$/.test(s));
  const baseOrigins = origins.length > 0 ? origins : ['https://www.openbot.love'];

  // In non-production preview environments (e.g. AI Studio Preview iframe), also permit
  // the preview host origins so developers can inspect the workbench in-browser without
  // weakening production (NODE_ENV=production) CSP strictness or ever using wildcard '*'.
  const previewOrigins =
    process.env.NODE_ENV !== 'production' && !process.env.OPENBOT_TRUSTED_ORIGINS
      ? ['https://aistudio.google.com', 'https://*.google.com', 'https://*.usercontent.goog']
      : [];

  const uniqueOrigins = Array.from(new Set([...baseOrigins, ...previewOrigins]));
  return `frame-ancestors 'self' ${uniqueOrigins.join(' ')}`;
}

async function startServer() {
  const app = express();
  const PORT = resolveServerPort();
  const frameAncestorsCsp = buildFrameAncestorsCsp();

  app.disable('x-powered-by');

  // Global security headers for OpenBot same-screen iframe embedding (strict origin allowlist, never '*')
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.removeHeader('X-Frame-Options');
    res.setHeader('Content-Security-Policy', frameAncestorsCsp);
    next();
  });

  // Lightweight health check endpoint for container probes & reverse-proxy monitoring
  app.get('/healthz', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      pluginId: PLUGIN_ID,
      version: PLUGIN_VERSION,
    });
  });

  // Capture rawBody strictly for HMAC-SHA256 verification on webhook/tombstone routes
  app.use(
    express.json({
      limit: '24mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );

  // Serve the generated 12-slide editable PowerPoint (.pptx) executive pitch deck
  app.get('/api/pitch/download.pptx', (_req: Request, res: Response) => {
    const candidates = [
      path.resolve(__dirname, 'public/downloads/tonghelitai-ai-strategy-deck.pptx'),
      path.resolve(__dirname, 'dist/downloads/tonghelitai-ai-strategy-deck.pptx'),
    ];
    const filePath = candidates.find((p) => fs.existsSync(p));
    if (!filePath) {
      res.status(404).json({ error: 'PPTX 文件尚未生成' });
      return;
    }
    const zhName = encodeURIComponent('通和立泰_AI智能化临床前评价战略汇报.pptx');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tonghelitai-ai-strategy-deck.pptx"; filename*=UTF-8''${zhName}`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  // Mount OpenBot Plugin Layer 1/2/3 & Workbench API routes
  app.use(createOpenBotRouter());

  const distDir = path.resolve(__dirname, 'dist');
  const isProduction = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProduction) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    const mode = process.env.PLUGIN_RUN_MODE === 'POC_LOCAL_MODE' ? 'POC_LOCAL_MODE' : 'DEMO_SEED_MODE';
    console.log(
      `[${PLUGIN_ID}] OpenBot Plugin Server listening on http://0.0.0.0:${PORT} (${mode}, env=${isProduction ? 'production' : 'development'})`,
    );
  });
}

startServer().catch((err) => {
  console.error(`[${PLUGIN_ID}] Failed to start server:`, err);
  process.exit(1);
});
