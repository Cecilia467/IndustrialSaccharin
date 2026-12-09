import { describe, expect, it } from 'vitest';

import {
  base64ToBytes,
  bytesToBase64,
  bytesToUtf8,
  decryptBackup,
  decryptBackupAsync,
  encryptBackup,
  encryptBackupAsync,
  isEncryptedBackup,
  utf8ToBytes,
} from './crypto';

describe('base64 / utf8 helpers', () => {
  it('往返编码中文与 emoji', () => {
    const bytes = utf8ToBytes('工业糖精 🍬');
    expect(bytesToUtf8(bytes)).toBe('工业糖精 🍬');
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  it('处理需要补位的长度', () => {
    for (const text of ['a', 'ab', 'abc', 'abcd']) {
      expect(base64ToBytes(bytesToBase64(utf8ToBytes(text)))).toEqual(utf8ToBytes(text));
    }
  });
});

describe('encryptBackup / decryptBackup', () => {
  it('正确口令可往返', () => {
    const plain = JSON.stringify({ hello: '世界', n: 42 });
    const payload = encryptBackup(plain, 'saccharin-123');
    expect(payload.kind).toBe('industrial-saccharin/encrypted');
    expect(decryptBackup(payload, 'saccharin-123')).toBe(plain);
  });

  it('每次加密的 salt / iv 都不同', () => {
    const a = encryptBackup('same', 'password');
    const b = encryptBackup('same', 'password');
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
  });

  it('错误口令抛错', () => {
    const payload = encryptBackup('secret', 'password');
    expect(() => decryptBackup(payload, 'wrong-pass')).toThrow('口令错误');
  });

  it('篡改密文会被认证失败拦住', () => {
    const payload = encryptBackup('secret', 'password');
    const data = payload.data;
    const tampered = { ...payload, data: `${data.slice(0, -4)}AAAA` };
    expect(() => decryptBackup(tampered, 'password')).toThrow('口令错误');
  });

  it('口令太短拒绝加密', () => {
    expect(() => encryptBackup('x', '123')).toThrow('至少 6 位');
  });

  it('isEncryptedBackup 能识别信封', () => {
    const payload = encryptBackup('x', 'password');
    expect(isEncryptedBackup(payload)).toBe(true);
    expect(isEncryptedBackup({ kind: 'industrial-saccharin/backup' })).toBe(false);
    expect(isEncryptedBackup(null)).toBe(false);
  });
});

describe('异步加密 / 解密（带进度）', () => {
  it('异步加密可被同步解密，反之亦然', async () => {
    const plain = JSON.stringify({ hello: '世界', n: 42 });
    const payload = await encryptBackupAsync(plain, 'saccharin-123');
    expect(decryptBackup(payload, 'saccharin-123')).toBe(plain);

    const syncPayload = encryptBackup(plain, 'saccharin-123');
    await expect(decryptBackupAsync(syncPayload, 'saccharin-123')).resolves.toBe(plain);
  });

  it('进度单调递增并最终到 1', async () => {
    const seen: number[] = [];
    await encryptBackupAsync('数据', 'password', (value) => seen.push(value));
    expect(seen.length).toBeGreaterThan(1);
    expect(seen[0]).toBeLessThan(1);
    expect(seen.at(-1)).toBe(1);
    for (let index = 1; index < seen.length; index += 1) {
      expect(seen[index]!).toBeGreaterThanOrEqual(seen[index - 1]!);
    }
  });

  it('异步解密口令错误时抛出可读错误', async () => {
    const payload = await encryptBackupAsync('secret', 'right-password');
    await expect(decryptBackupAsync(payload, 'wrong-password')).rejects.toThrow('口令错误或备份已损坏。');
  });
});
