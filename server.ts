import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createOpenBotRouter } from './src/server/routes/openbot-routes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT ?? 3000);

  // Capture rawBody strictly for HMAC-SHA256 verification on webhook/tombstone routes
  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );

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
    console.log(`[tonghe-digipath-cro] OpenBot Plugin Server listening on http://0.0.0.0:${PORT} (${mode})`);
  });
}

startServer().catch((err) => {
  console.error('[tonghe-digipath-cro] Failed to start server:', err);
  process.exit(1);
});
