import { describe, expect, it } from 'vitest';
import { detectPlatformCapabilities } from '../services/alertEngine';

describe('Metro Reminder Client Services', () => {
  it('detects browser capabilities and provides honest background tracking notice', () => {
    const caps = detectPlatformCapabilities();
    expect(typeof caps.honestNotice).toBe('string');
    expect(caps.honestNotice.length).toBeGreaterThan(20);
    expect(['default', 'granted', 'denied', 'unsupported']).toContain(caps.notificationPermission);
  });
});
