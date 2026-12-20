import express from 'express';
import { authRouter } from './auth/index.ts';
import { adminRouter } from './admin/index.ts';
import { bookRouterV2 } from './books/index.ts';
import { movieRouterV2 } from './movies/index.ts';
import { profileRouterV2 } from './profile/index.ts';
import { profilePictureRouter } from './profilepicture/index.ts';
import { shareRouter } from './share/index.ts';
import { emailRouter } from './email/index.ts';
import { verifyToken } from '../middleware/verifytoken.ts';
import swaggerUi from 'swagger-ui-express';
import { requireAdmin } from '../middleware/requirerole.ts';
import { userEnabled } from '../middleware/userenabled.ts';
import { bulletinsRouter } from './bulletins/index.ts';
import { cspRouter } from './csp/index.ts';
import { openApiDocument } from '../docs/index.ts';
import { swaggerUiCss, swaggerUiFavicon } from '../docs/swagger-theme.ts';
import { serveSwaggerAssets } from '../docs/swagger-assets.ts';
import { db } from '../db/config.ts';
import { Logger } from '../util/logger.ts';
import { ErrorWithStatus } from '../util/errorhandler.ts';

export const routerV2 = express.Router();

const swaggerUiOptions = {
  customSiteTitle: 'Eino API Docs v2',
  customCss: swaggerUiCss,
  customfavIcon: swaggerUiFavicon,
  swaggerOptions: { persistAuthorization: true },
} satisfies swaggerUi.SwaggerUiOptions;

// serveFiles' first handler serves the init script that reads swaggerOptions. Its second
// serves swagger-ui-dist from disk, which a compiled executable doesn't have.
const [serveSwaggerInit] = swaggerUi.serveFiles(openApiDocument, swaggerUiOptions);
routerV2.use('/docs', serveSwaggerInit, serveSwaggerAssets);
routerV2.get('/docs', swaggerUi.setup(openApiDocument, swaggerUiOptions));
routerV2.get('/docs.json', (_, res) => {
  res.json(openApiDocument);
});

// Container health probe. Starting and draining are already answered with 503 by the
// availability check in app.ts, so this only confirms the database answers.
routerV2.get('/health', async (_, res) => {
  try {
    await db.one('SELECT 1');
  } catch (error) {
    Logger.warn('Health check failed', { error: error instanceof Error ? error.message : error });
    throw new ErrorWithStatus(503, 'unhealthy', 'Database unavailable');
  }
  res.status(200).json({ status: 'ok' });
});

routerV2.use('/auth', authRouter);
routerV2.use('/admin', verifyToken, userEnabled, requireAdmin, adminRouter);
routerV2.use('/list/books', verifyToken, userEnabled, bookRouterV2);
routerV2.use('/list/movies', verifyToken, userEnabled, movieRouterV2);
routerV2.use('/profile', verifyToken, userEnabled, profileRouterV2);
routerV2.use('/profilepicture', profilePictureRouter);
routerV2.use('/share', shareRouter);
routerV2.use('/email', verifyToken, userEnabled, emailRouter);
routerV2.use('/bulletins', bulletinsRouter);
routerV2.use('/csp-report', cspRouter);
