/**
 * 图片附件的小工具。
 *
 * 聊天里附的图片统一存成 data URI（`data:image/jpeg;base64,...`），
 * 好处是 Web / 原生同一套、直接进备份；代价是体积，所以只允许压缩后的小图。
 */

export interface ParsedDataUri {
  mediaType: string;
  data: string;
}

const DATA_URI = /^data:([^;,]+);base64,(.+)$/;

/** 解析 data URI；不是 base64 图片就返回 null */
export function parseImageDataUri(uri: string): ParsedDataUri | null {
  if (typeof uri !== 'string') return null;
  const match = DATA_URI.exec(uri.trim());
  if (!match) return null;
  const [, mediaType, data] = match;
  if (!mediaType?.startsWith('image/') || !data) return null;
  return { mediaType, data };
}

/** 粗估 data URI 的字节数（base64 每 4 个字符 3 字节） */
export function estimateDataUriBytes(uri: string): number {
  const parsed = parseImageDataUri(uri);
  if (!parsed) return 0;
  return Math.round((parsed.data.length * 3) / 4);
}

/** 单张图片的上限：压缩后再大就不收了，避免把本地存储撑爆 */
export const MAX_IMAGE_BYTES = 900 * 1024;
