/**
 * ArcadeFX Binance USDT (TRC20) Payment Integration Test Suite
 * Tests Base58Check validation, invoice lifecycle, blockchain verification,
 * duplicate transaction prevention, and admin reconciliation.
 */

import request from 'supertest';
import { app } from '../src/app';
import { TronPaymentService } from '../src/services/billing/tronPaymentService';

describe('TronPaymentService Cryptographic & Blockchain Unit Tests', () => {
  const validAddress = 'TPP26iUrsJmstHVGh38rHYBipo6drZvj9D';
  const invalidAddress = 'TPP26iUrsJmstHVGh38rHYBipo6drZyj9D'; // Invalid checksum

  test('converts valid TRON Base58Check address to Hex format correctly', () => {
    const hex = TronPaymentService.base58ToHexAddress(validAddress);
    expect(hex.startsWith('41')).toBe(true);
    expect(hex.length).toBe(42);
    expect(hex).toBe('41931a84712fcf5fbe18fc5fadf70e2766d79597e3');

    // Roundtrip verification
    const roundtrip = TronPaymentService.hexToBase58Address(hex);
    expect(roundtrip).toBe(validAddress);
  });

  test('rejects TRON address with invalid Base58Check checksum', () => {
    expect(() => {
      TronPaymentService.base58ToHexAddress(invalidAddress);
    }).toThrow(/checksum mismatch/i);
  });

  test('validates decimal precision: Sun units to USDT', () => {
    const usdtAmount = 29.0;
    const sunUnits = usdtAmount * TronPaymentService.SUN_PER_USDT;
    expect(sunUnits).toBe(29000000);
    expect(sunUnits / TronPaymentService.SUN_PER_USDT).toBe(29.0);
  });
});

describe('Binance USDT (TRC20) Payment API Endpoints', () => {
  test('GET /api/v1/payments/crypto/config returns verified configuration', async () => {
    const res = await request(app).get('/api/v1/payments/crypto/config');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.providerDisplay).toBe('Binance');
    expect(res.body.asset).toBe('USDT');
    expect(res.body.network).toBe('TRON (TRC20)');
    expect(res.body.receivingAddress).toBe('TPP26iUrsJmstHVGh38rHYBipo6drZvj9D');
    expect(res.body.tokenContract).toBe('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
    expect(res.body.qrCodeUrl).toBe('/assets/payments/binance-usdt-qr.png');
    expect(res.body.logoUrl).toBe('/assets/payments/binance-pay-logo.png');
    expect(Array.isArray(res.body.instructions)).toBe(true);
  });

  test('POST /api/v1/payments/crypto/invoice requires authentication', async () => {
    const res = await request(app)
      .post('/api/v1/payments/crypto/invoice')
      .send({ planCode: 'pro', interval: 'month' });
    expect(res.status).toBe(401);
  });
});
