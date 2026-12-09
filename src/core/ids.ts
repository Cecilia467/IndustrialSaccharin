let counter = 0;

/** 无依赖的短 ID 生成：时间戳 + 递增计数 + 随机后缀 */
export function createId(prefix = ''): string {
  counter = (counter + 1) % 0xffff;
  const time = Date.now().toString(36);
  const seq = counter.toString(36).padStart(3, '0');
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}${prefix ? '_' : ''}${time}${seq}${rand}`;
}
