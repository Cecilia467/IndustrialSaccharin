import { describe, expect, it } from 'vitest';

import { MAX_IMAGE_BYTES, estimateDataUriBytes, parseImageDataUri } from './media';

const JPEG = 'data:image/jpeg;base64,AAAA';

describe('parseImageDataUri', () => {
  it('解析 base64 图片', () => {
    expect(parseImageDataUri(JPEG)).toEqual({ mediaType: 'image/jpeg', data: 'AAAA' });
    expect(parseImageDataUri('data:image/png;base64,BBBB')?.mediaType).toBe('image/png');
  });

  it('非图片 / 非 base64 / 空值都返回 null', () => {
    expect(parseImageDataUri('data:text/plain;base64,AAAA')).toBeNull();
    expect(parseImageDataUri('https://example.com/a.jpg')).toBeNull();
    expect(parseImageDataUri('')).toBeNull();
    expect(parseImageDataUri(undefined as unknown as string)).toBeNull();
  });

  it('估算体积', () => {
    expect(estimateDataUriBytes('data:image/jpeg;base64,AAAA')).toBe(3);
    expect(estimateDataUriBytes('not-a-uri')).toBe(0);
    expect(MAX_IMAGE_BYTES).toBeGreaterThan(0);
  });
});
