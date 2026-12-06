const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateId(prefix: string): string {
  return `${prefix}_${randomHex(10)}`;
}

export function generateBookingRef(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `BK-${code}`;
}
