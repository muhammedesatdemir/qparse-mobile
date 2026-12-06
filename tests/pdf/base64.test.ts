import { describe, expect, it } from 'vitest';
import { base64ByteLength } from '../../src/pdf/base64';

describe('base64ByteLength', () => {
  it('matches the decoded size for every padding length', () => {
    for (const size of [0, 1, 2, 3, 4, 5, 255, 1000]) {
      const bytes = Buffer.alloc(size, 7);
      expect(base64ByteLength(bytes.toString('base64'))).toBe(size);
    }
  });
});
