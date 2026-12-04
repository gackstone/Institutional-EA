import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { app } from '../src/app';

const releaseFixtureDir = path.resolve(process.cwd(), 'downloads');
const releaseFixturePath = path.join(releaseFixtureDir, 'latest.json');
const releaseFixture = {
  product: 'MT5-001 Companion Cockpit',
  version: '1.2.0',
  platform: 'Windows 10 / 11 (64-bit)',
  installerFilename: 'MT5-OO1-Companion-Setup.exe',
  downloadUrl: 'https://arcadefx-test.vercel-storage.com/MT5-OO1-Companion-Setup.exe',
  fileSizeBytes: 156692667,
  fileSizeFormatted: '149.4 MB',
  sha256: 'e740cf3064c84b1c0fac6a1f1aa9c85b916aa5a0ba2c9abeb6b45a36b6ab4b3c',
  signatureStatus: 'unsigned',
  prerequisites: [],
  publishedAt: '2026-12-04T00:00:00.000Z',
  available: true
};
let previousReleaseFixture: string | null = null;

beforeAll(() => {
  fs.mkdirSync(releaseFixtureDir, { recursive: true });
  if (fs.existsSync(releaseFixturePath)) {
    previousReleaseFixture = fs.readFileSync(releaseFixturePath, 'utf8');
  }
  fs.writeFileSync(releaseFixturePath, JSON.stringify(releaseFixture), 'utf8');
});

afterAll(() => {
  if (previousReleaseFixture === null) {
    fs.rmSync(releaseFixturePath, { force: true });
    if (fs.existsSync(releaseFixtureDir) && fs.readdirSync(releaseFixtureDir).length === 0) {
      fs.rmdirSync(releaseFixtureDir);
    }
  } else {
    fs.writeFileSync(releaseFixturePath, previousReleaseFixture, 'utf8');
  }
});

describe('Phase 27: Production API Routing & JSON Regression Tests', () => {
  it('GET /api/health must return JSON and never HTML', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.text).not.toContain('<!doctype html>');
    expect(res.text).not.toContain('<html');
    expect(res.body.success).toBe(true);
    expect(res.body.service).toMatch(/Arcade Fx/);
    expect(res.body.version).toBeDefined();
  });

  it('GET /health (dual-mounted) must return JSON and never HTML', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.text).not.toContain('<!doctype html>');
    expect(res.body.success).toBe(true);
  });

  it('GET /api/v1/mt5/bridge/device/status without token must return JSON 401 and never HTML', async () => {
    const res = await request(app).get('/api/v1/mt5/bridge/device/status');
    expect(res.status).toBe(401);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.text).not.toContain('<!doctype html>');
    expect(res.body.authorized).toBe(false);
  });

  it('GET /v1/mt5/bridge/device/status (dual-mounted) must return JSON 401 and never HTML', async () => {
    const res = await request(app).get('/v1/mt5/bridge/device/status');
    expect(res.status).toBe(401);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.text).not.toContain('<!doctype html>');
    expect(res.body.authorized).toBe(false);
  });

  it('POST /api/v1/mt5/bridge/session/create must return JSON 200 and never HTML', async () => {
    const res = await request(app)
      .post('/api/v1/mt5/bridge/session/create')
      .send({ deviceName: 'Jest Test Runner' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.text).not.toContain('<!doctype html>');
    expect(res.body.success).toBe(true);
    expect(res.body.sessionCode).toBeDefined();
  });

  it('Unknown /api route must return JSON 404 and never HTML', async () => {
    const res = await request(app).get('/api/unknown/endpoint/path');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.text).not.toContain('<!doctype html>');
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('GET /api/downloads/mt5-companion returns verified release metadata JSON', async () => {
    const res = await request(app).get('/api/downloads/mt5-companion');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.success).toBe(true);
    expect(res.body.version).toBe('1.2.0');
    expect(res.body.installerFilename).toBe('MT5-OO1-Companion-Setup.exe');
    expect(res.body.sha256).toBe('e740cf3064c84b1c0fac6a1f1aa9c85b916aa5a0ba2c9abeb6b45a36b6ab4b3c');
    expect(res.body.downloadUrl).toContain('vercel-storage.com');
  });

  it('GET /api/downloads/mt5-companion?download=1 redirects 302 to Vercel Blob installer', async () => {
    const res = await request(app).get('/api/downloads/mt5-companion?download=1');
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('https://');
    expect(res.headers.location).toContain('MT5-OO1-Companion-Setup.exe');
  });

  it('GET /api/downloads/mt5-companion/version returns standardized version payload', async () => {
    const res = await request(app).get('/api/downloads/mt5-companion/version');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.success).toBe(true);
    expect(res.body.application).toBe('MT5-001-Companion');
    expect(res.body.latestVersion).toBe('1.2.0');
    expect(res.body.minimumSupportedVersion).toBe('1.0.0');
    expect(res.body.platform).toBe('windows-x64');
    expect(res.body.sha256).toBe('e740cf3064c84b1c0fac6a1f1aa9c85b916aa5a0ba2c9abeb6b45a36b6ab4b3c');
    expect(Array.isArray(res.body.releaseNotes)).toBe(true);
    expect(res.body.mandatoryUpdate).toBe(false);
  });

  it('GET /api/v1/bot/agent/version returns aligned version check info', async () => {
    const res = await request(app).get('/api/v1/bot/agent/version');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.success).toBe(true);
    expect(res.body.latestVersion).toBe('1.2.0');
    expect(res.body.sha256).toBe('e740cf3064c84b1c0fac6a1f1aa9c85b916aa5a0ba2c9abeb6b45a36b6ab4b3c');
  });
});
