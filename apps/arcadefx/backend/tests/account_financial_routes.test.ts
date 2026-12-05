import request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { app } from '../src/app';
import { initDatabase } from '../src/db/db';
import { AuthService } from '../src/services/auth.service';

describe('Account and financial API routes', () => {
  let ownerToken: string;
  let otherToken: string;
  let accountId: string;

  beforeAll(async () => {
    await initDatabase();
    const owner = await AuthService.syncSupabaseUser({ id: uuidv4(), email: `demo-owner-${Date.now()}@example.test` });
    const other = await AuthService.syncSupabaseUser({ id: uuidv4(), email: `demo-other-${Date.now()}@example.test` });
    ownerToken = AuthService.generateToken(owner);
    otherToken = AuthService.generateToken(other);
    const created = await request(app)
      .post('/api/v1/demo-accounts')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Route Test', currency: 'USD', startingBalance: '10000', leverage: 100, accountType: 'STANDARD' });
    expect(created.status).toBe(201);
    accountId = created.body.account.id;
  });

  it('requires authentication and lists only the authenticated user’s virtual accounts', async () => {
    expect((await request(app).get('/api/v1/demo-accounts')).status).toBe(401);
    const response = await request(app).get('/api/v1/demo-accounts').set('Authorization', `Bearer ${ownerToken}`);
    expect(response.status).toBe(200);
    expect(response.body.accounts.map((account: any) => account.id)).toContain(accountId);
  });

  it('returns account details only to the owner', async () => {
    const ownerResponse = await request(app).get(`/api/v1/demo-accounts/${accountId}`).set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerResponse.status).toBe(200);
    expect(ownerResponse.body.account.id).toBe(accountId);

    const otherResponse = await request(app).get(`/api/v1/demo-accounts/${accountId}`).set('Authorization', `Bearer ${otherToken}`);
    expect(otherResponse.status).toBe(404);
  });

  it('returns separate zero-balance USD and KES wallets through the financial API', async () => {
    const response = await request(app).get('/api/v1/financial/wallets').set('Authorization', `Bearer ${ownerToken}`);
    expect(response.status).toBe(200);
    expect(response.body.wallets.map((wallet: any) => wallet.currency).sort()).toEqual(['KES', 'USD']);
    expect(response.body.wallets.every((wallet: any) => wallet.balance === '0.00')).toBe(true);
  });
});
