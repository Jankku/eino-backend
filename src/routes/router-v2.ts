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
import { openApiDocument } from '../docs/index.ts';
import { swaggerUiCss, swaggerUiFavicon } from '../docs/swagger-theme.ts';

export const routerV2 = express.Router();

const swaggerUiOptions = {
  customSiteTitle: 'Eino API Docs v2',
  customCss: swaggerUiCss,
  customfavIcon: swaggerUiFavicon,
  swaggerOptions: { persistAuthorization: true },
} satisfies swaggerUi.SwaggerUiOptions;

// serveFiles serves the init script that reads swaggerOptions.
routerV2.use('/docs', swaggerUi.serveFiles(openApiDocument, swaggerUiOptions));
routerV2.get('/docs', swaggerUi.setup(openApiDocument, swaggerUiOptions));
routerV2.get('/docs.json', (_, res) => {
  res.json(openApiDocument);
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
