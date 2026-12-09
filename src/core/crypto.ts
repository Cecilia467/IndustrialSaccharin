import { gcm } from '@noble/ciphers/aes.js';
import { hmac } from '@noble/hashes/hmac.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * 备份加密：PBKDF2-SHA256 派生密钥 + AES-256-GCM。
 * 纯 JS 实现（@noble/*），Web / iOS / Android 行为一致，不依赖平台原生加密。
 */

export const ENCRYPTED_KIND = 'industrial-saccharin/encrypted';
export const PBKDF2_ITERATIONS = 120_000;

export interface EncryptedBackup {
  kind: typeof ENCRYPTED_KIND;
  version: 1;
  kdf: 'pbkdf2-sha256';
  iterations: number;
  salt: string;
  iv: string;
  data: string;
}

export function isEncryptedBackup(value: unknown): value is EncryptedBackup {
  const payload = value as EncryptedBackup;
  return (
    typeof payload === 'object' &&
    payload !== null &&
    payload.kind === ENCRYPTED_KIND &&
    typeof payload.salt === 'string' &&
    typeof payload.iv === 'string' &&
    typeof payload.data === 'string'
  );
}

function randomBytes(length: number): Uint8Array {
  const source = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (!source?.getRandomValues) {
    throw new Error('当前环境缺少安全随机数源，无法加密导出。');
  }
  const bytes = new Uint8Array(length);
  source.getRandomValues(bytes);
  return bytes;
}

export function utf8ToBytes(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(input);
  const bytes: number[] = [];
  for (const char of input) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
  let output = '';
  for (let index = 0; index < bytes.length;) {
    const byte = bytes[index] ?? 0;
    if (byte < 0x80) {
      output += String.fromCharCode(byte);
      index += 1;
    } else if (byte < 0xe0) {
      output += String.fromCharCode(((byte & 0x1f) << 6) | ((bytes[index + 1] ?? 0) & 0x3f));
      index += 2;
    } else if (byte < 0xf0) {
      output += String.fromCharCode(
        ((byte & 0x0f) << 12) | (((bytes[index + 1] ?? 0) & 0x3f) << 6) | ((bytes[index + 2] ?? 0) & 0x3f),
      );
      index += 3;
    } else {
      const code =
        ((byte & 0x07) << 18) |
        (((bytes[index + 1] ?? 0) & 0x3f) << 12) |
        (((bytes[index + 2] ?? 0) & 0x3f) << 6) |
        ((bytes[index + 3] ?? 0) & 0x3f);
      output += String.fromCodePoint(code);
      index += 4;
    }
  }
  return output;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1] ?? 0;
    const c = bytes[index + 2] ?? 0;
    const triplet = (a << 16) | (b << 8) | c;
    output += BASE64_CHARS[(triplet >> 18) & 0x3f];
    output += BASE64_CHARS[(triplet >> 12) & 0x3f];
    output += index + 1 < bytes.length ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    output += index + 2 < bytes.length ? BASE64_CHARS[triplet & 0x3f] : '=';
  }
  return output;
}

export function base64ToBytes(input: string): Uint8Array {
  const clean = input.replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes: number[] = [];
  for (let index = 0; index < clean.length; index += 4) {
    const chunk = clean.slice(index, index + 4);
    const values = chunk.split('').map((char) => (char === '=' ? -1 : BASE64_CHARS.indexOf(char)));
    const [v0 = -1, v1 = -1, v2 = -1, v3 = -1] = values;
    const triplet = ((v0 & 0xff) << 18) | ((v1 & 0xff) << 12) | ((v2 & 0xff) << 6) | (v3 & 0xff);
    bytes.push((triplet >> 16) & 0xff);
    if (v2 >= 0) bytes.push((triplet >> 8) & 0xff);
    if (v3 >= 0) bytes.push(triplet & 0xff);
  }
  return new Uint8Array(bytes);
}

function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Uint8Array {
  return pbkdf2(sha256, utf8ToBytes(passphrase.normalize('NFKC')), salt, {
    c: iterations,
    dkLen: 32,
  });
}

/** 让出一次事件循环，让进度条有机会重绘 */
function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * PBKDF2-SHA256 的分片版本：算法与 `pbkdf2` 一致（dkLen=32 只需一个 block），
 * 但每跑一小批就让出事件循环并回报进度，避免加密几秒内界面像卡死。
 */
async function deriveKeyAsync(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  onProgress: (fraction: number) => void,
): Promise<Uint8Array> {
  const password = utf8ToBytes(passphrase.normalize('NFKC'));
  const block = new Uint8Array(salt.length + 4);
  block.set(salt);
  // INT(1)：大端
  block[salt.length + 3] = 1;

  let u = hmac(sha256, password, block);
  const output = Uint8Array.from(u);
  const chunk = 2000;
  let done = 1;

  while (done < iterations) {
    const step = Math.min(chunk, iterations - done);
    for (let index = 0; index < step; index += 1) {
      u = hmac(sha256, password, u);
      for (let byte = 0; byte < output.length; byte += 1) {
        output[byte] = output[byte]! ^ u[byte]!;
      }
    }
    done += step;
    onProgress(done / iterations);
    await yieldToUi();
  }

  onProgress(1);
  return output;
}

export function encryptBackup(plaintext: string, passphrase: string): EncryptedBackup {
  if (passphrase.trim().length < 6) {
    throw new Error('口令至少 6 位。');
  }
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const data = gcm(key, iv).encrypt(utf8ToBytes(plaintext));

  return {
    kind: ENCRYPTED_KIND,
    version: 1,
    kdf: 'pbkdf2-sha256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(data),
  };
}

/** 解密失败（口令错误或数据被篡改）统一抛出可读错误，不泄露细节 */
export function decryptBackup(payload: EncryptedBackup, passphrase: string): string {
  try {
    const salt = base64ToBytes(payload.salt);
    const iv = base64ToBytes(payload.iv);
    const key = deriveKey(passphrase, salt, payload.iterations || PBKDF2_ITERATIONS);
    const plain = gcm(key, iv).decrypt(base64ToBytes(payload.data));
    return bytesToUtf8(plain);
  } catch {
    throw new Error('口令错误或备份已损坏。');
  }
}

/** 进度回调：0 → 1。密钥派生占大头，编码 / 加解密只是尾段 */
export type CryptoProgress = (fraction: number) => void;

const DERIVE_SHARE = 0.9;

/**
 * 异步加密（带进度）：与 `encryptBackup` 结果格式完全一致，可互相解密。
 * 用于「加密导出」——120k 轮 PBKDF2 在低端机上要几百毫秒到几秒，
 * 同步跑会让界面看着像卡死。
 */
export async function encryptBackupAsync(
  plaintext: string,
  passphrase: string,
  onProgress: CryptoProgress = () => {},
): Promise<EncryptedBackup> {
  if (passphrase.trim().length < 6) {
    throw new Error('口令至少 6 位。');
  }
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  onProgress(0.01);
  const key = await deriveKeyAsync(passphrase, salt, PBKDF2_ITERATIONS, (fraction) =>
    onProgress(0.01 + fraction * DERIVE_SHARE),
  );
  await yieldToUi();
  const data = gcm(key, iv).encrypt(utf8ToBytes(plaintext));
  onProgress(0.98);
  const payload: EncryptedBackup = {
    kind: ENCRYPTED_KIND,
    version: 1,
    kdf: 'pbkdf2-sha256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(data),
  };
  onProgress(1);
  return payload;
}

/** 异步解密（带进度），与 `decryptBackup` 等价 */
export async function decryptBackupAsync(
  payload: EncryptedBackup,
  passphrase: string,
  onProgress: CryptoProgress = () => {},
): Promise<string> {
  try {
    const salt = base64ToBytes(payload.salt);
    const iv = base64ToBytes(payload.iv);
    const iterations = payload.iterations || PBKDF2_ITERATIONS;
    onProgress(0.01);
    const key = await deriveKeyAsync(passphrase, salt, iterations, (fraction) =>
      onProgress(0.01 + fraction * DERIVE_SHARE),
    );
    await yieldToUi();
    const plain = gcm(key, iv).decrypt(base64ToBytes(payload.data));
    onProgress(0.99);
    const text = bytesToUtf8(plain);
    onProgress(1);
    return text;
  } catch {
    throw new Error('口令错误或备份已损坏。');
  }
}
