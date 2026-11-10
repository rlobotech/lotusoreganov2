import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().min(1),
  ALLOWED_ORIGIN: z.string().optional(),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  TIME_SCALE: z.coerce.number().min(1).default(1),
  /** Folder of the built web app (apps/web/dist). When set, the API serves the game itself. */
  WEB_DIST: z.string().optional(),
  /** Send the login cookie as Secure outside production too (needed behind an HTTPS tunnel). */
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
});

export interface Config {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  /** Address to listen on. The Lightsail server uses 127.0.0.1 so only Caddy can reach it. */
  host: string;
  databaseUrl: string;
  allowedOrigin: string | undefined;
  sessionTtlDays: number;
  /** Dev only: divides activity durations. Always 1 in production. */
  timeScale: number;
  cookieSecure: boolean;
  webDist: string | undefined;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const e = envSchema.parse(env);
  if (e.NODE_ENV === 'production' && e.TIME_SCALE !== 1) {
    throw new Error('TIME_SCALE must be 1 in production');
  }
  if (e.NODE_ENV === 'production' && !e.ALLOWED_ORIGIN) {
    throw new Error('ALLOWED_ORIGIN is required in production');
  }
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    host: e.HOST,
    databaseUrl: e.DATABASE_URL,
    allowedOrigin: e.ALLOWED_ORIGIN,
    sessionTtlDays: e.SESSION_TTL_DAYS,
    timeScale: e.TIME_SCALE,
    cookieSecure: e.COOKIE_SECURE ? e.COOKIE_SECURE === 'true' : e.NODE_ENV === 'production',
    webDist: e.WEB_DIST,
  };
}
