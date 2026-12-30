import fs from 'node:fs';
import path from 'node:path';
import express, { Router, type Request, type Response } from 'express';

/** The built web app. File names in `assets` change with their content; index.html names the current ones. */
export function createWebAppRouter(distPath: string): Router {
  const router = Router();
  router.use('/assets', express.static(path.join(distPath, 'assets'), { immutable: true, maxAge: '1y', index: false }));
  // A missing file must not get the page itself: the browser, or a cache in front, would keep it as a script
  router.use('/assets', (_req: Request, res: Response) => {
    res.status(404).set('Cache-Control', 'no-store').type('text/plain').send('Not found');
  });

  const noCache = (res: Response) => res.set('Cache-Control', 'no-cache');
  router.use(
    express.static(distPath, {
      setHeaders: (res, file) => {
        if (file.endsWith('.html')) noCache(res as Response);
      },
    })
  );
  const indexPath = path.join(distPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    router.get(/.*/, (_req: Request, res: Response) => {
      noCache(res).sendFile(indexPath, { cacheControl: false });
    });
  }
  return router;
}
