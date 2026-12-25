import { describe, expect, it, vi } from 'vitest';
import { logger } from '@/lib/server/logger';

describe('auth log redaction', () => {
  it('redacts synthetic sensitive values at every structured context level', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      const fixture = 'synthetic-canary-value';
      logger.info('auth event', {
        token: fixture,
        nested: { password: fixture, otp: fixture, cookie: fixture, apiKey: fixture },
        details: [{ authorization: fixture, status: 'ok' }],
      });
      const output = JSON.stringify(log.mock.calls);
      expect(output).not.toContain(fixture);
      expect(output).toContain('[REDACTED]');
      expect(output).toContain('auth event');
    } finally {
      log.mockRestore();
    }
  });
});
