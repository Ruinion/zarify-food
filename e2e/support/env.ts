/** Where the suite's servers listen; ports apart from the development ones (3000, 3001, 8081). */
export const API_PORT = Number(process.env.E2E_API_PORT ?? 3100);
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3101);
export const PHONE_PORT = Number(process.env.E2E_PHONE_PORT ?? 3102);
export const API = `http://localhost:${API_PORT}/v1`;
export const WEB = `http://localhost:${WEB_PORT}`;
export const PHONE = `http://localhost:${PHONE_PORT}`;
/** A database of its own, dropped and seeded on every run. */
export const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://zarify:zarify@localhost:5432/zarify_e2e?schema=public";
