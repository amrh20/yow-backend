import { createHash, timingSafeEqual } from 'crypto';

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function tokenHashesMatch(
  token: string,
  storedHash: string | null | undefined,
): boolean {
  if (!storedHash) {
    return false;
  }
  const actual = Buffer.from(hashToken(token));
  const expected = Buffer.from(storedHash);
  if (actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(actual, expected);
}
