import express from 'express';
import { receiveCspReport } from '../../services/csp.ts';

export const cspRouter = express.Router();

cspRouter.post(
  '/',
  express.json({ type: ['application/reports+json', 'application/csp-report'], limit: '32kb' }),
  receiveCspReport,
);
