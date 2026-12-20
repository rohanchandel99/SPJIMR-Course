import { createApiApp } from '../server/lib/apiApp.ts';

// Vercel Serverless Function entrypoint handling all /api/* routes
const app = createApiApp();

export default app;
