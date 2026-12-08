import { describe, expect, it, vi } from 'vitest';
import { singleFlight } from '../../src/repair/lock';

describe('singleFlight', () => {
  it('refuses a second task while one runs, and frees the lock afterwards', async () => {
    let release = () => {};
    const first = singleFlight(() => new Promise<void>((resolve) => (release = resolve)));
    const second = vi.fn(async () => undefined);
    expect(await singleFlight(second)).toBe(false);
    expect(second).not.toHaveBeenCalled();
    release();
    expect(await first).toBe(true);
    expect(await singleFlight(second)).toBe(true);
  });

  it('frees the lock when the task throws', async () => {
    await expect(singleFlight(async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(await singleFlight(async () => undefined)).toBe(true);
  });
});
