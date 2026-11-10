import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { createPool, type Pool } from '../src/db/pool.ts';

const DATABASE_URL = process.env.TEST_DATABASE_URL!;

describe('serving the built web app', () => {
  let pool: Pool;
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'webdist-'));
    writeFileSync(join(dir, 'index.html'), '<title>Lotus</title>');
    pool = createPool(DATABASE_URL);
    const config = loadConfig({
      NODE_ENV: 'test',
      DATABASE_URL,
      WEB_DIST: dir,
      COOKIE_SECURE: 'true',
    } as NodeJS.ProcessEnv);
    app = await buildApp({ config, pool, rateLimit: false });
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('serves the page and keeps the API under /api', async () => {
    const page = await app.inject({ method: 'GET', url: '/' });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('Lotus');
    const api = await app.inject({ method: 'GET', url: '/api/health' });
    expect(api.json()).toEqual({ ok: true });
    expect((await app.inject({ method: 'GET', url: '/api/world' })).statusCode).toBe(200);
  });

  it('can send the cookie as Secure outside production', () => {
    expect(
      loadConfig({
        NODE_ENV: 'development',
        DATABASE_URL,
        COOKIE_SECURE: 'true',
      } as NodeJS.ProcessEnv).cookieSecure,
    ).toBe(true);
    expect(
      loadConfig({ NODE_ENV: 'development', DATABASE_URL } as NodeJS.ProcessEnv).cookieSecure,
    ).toBe(false);
  });
});
