import request from 'supertest';
import { app } from '../src/app';
import { AuthService } from '../src/services/auth.service';

describe('authentication availability responses', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns 503 with Retry-After when a verified-session dependency is unavailable', async () => {
    jest.spyOn(AuthService, 'verifyTokenDetailed').mockResolvedValue({ valid: false, failureReason: 'DB_SYNC_FAILED' });

    const response = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', 'Bearer valid-session-token');

    expect(response.status).toBe(503);
    expect(response.headers['retry-after']).toBe('2');
    expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(response.body.error.message).toMatch(/login is valid/i);
  });

  it('keeps unexpected verifier failures distinct from invalid credentials and dependency outages', async () => {
    jest.spyOn(AuthService, 'verifyTokenDetailed').mockRejectedValue(new Error('simulated verifier exception'));

    const response = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', 'Bearer session-token');

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('AUTH_VERIFICATION_FAILED');
    expect(response.body.error.message).not.toContain('simulated verifier exception');
  });
});
