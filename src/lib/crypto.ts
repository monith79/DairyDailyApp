/**
 * Client-side AES-256-GCM encryption & PBKDF2 key derivation via Web Crypto API.
 * Used for both local IndexedDB encryption at rest and optional zero-knowledge cloud vault encryption.
 */

const PBKDF2_ITERATIONS = 150000;
const VERIFIER_SENTINEL = 'DAYMARK_VAULT_VERIFIED_V1';

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltBase64(): string {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return bytesToBase64(salt);
}

export async function generateDeviceKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable for device-local rest encryption
    ['encrypt', 'decrypt']
  );
}

export async function deriveKeyFromPassphrase(
  passphrase: string,
  saltBase64: string
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const salt = base64ToBytes(saltBase64);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptJsonWithKey(
  payload: unknown,
  key: CryptoKey
): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptJsonWithKey<T>(
  ciphertext: string,
  iv: string,
  key: CryptoKey
): Promise<T> {
  const cipherBytes = base64ToBytes(ciphertext);
  const ivBytes = base64ToBytes(iv);
  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes as BufferSource },
    key,
    cipherBytes as BufferSource
  );
  const text = new TextDecoder().decode(decryptedBuffer);
  return JSON.parse(text) as T;
}

export async function createVaultVerifier(key: CryptoKey): Promise<string> {
  const { ciphertext, iv } = await encryptJsonWithKey(
    { sentinel: VERIFIER_SENTINEL },
    key
  );
  return `${iv}.${ciphertext}`;
}

export async function verifyVaultKey(verifier: string, key: CryptoKey): Promise<boolean> {
  try {
    const [iv, ciphertext] = verifier.split('.');
    if (!iv || !ciphertext) return false;
    const decoded = await decryptJsonWithKey<{ sentinel: string }>(ciphertext, iv, key);
    return decoded.sentinel === VERIFIER_SENTINEL;
  } catch {
    return false;
  }
}
