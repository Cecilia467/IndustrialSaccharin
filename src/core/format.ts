const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** 日期文案语言；与 i18n 的 Locale 结构一致，但不反向依赖 i18n，保持 core/ 纯净 */
export type DateLocale = 'zh' | 'en';

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatClock(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** 列表用的相对时间：刚刚 / 12 分钟前 / 昨天 / 11月3日 */
export function formatRelative(ts: number, options: { now?: number; locale?: DateLocale } = {}): string {
  const { now = Date.now(), locale = 'zh' } = options;
  const diff = now - ts;
  const en = locale === 'en';

  if (diff < MINUTE) return en ? 'just now' : '刚刚';
  if (diff < HOUR) {
    const n = Math.floor(diff / MINUTE);
    return en ? `${n} min ago` : `${n} 分钟前`;
  }
  if (diff < DAY) {
    const n = Math.floor(diff / HOUR);
    return en ? `${n} h ago` : `${n} 小时前`;
  }
  if (diff < 2 * DAY) return en ? 'yesterday' : '昨天';
  if (diff < 7 * DAY) {
    const n = Math.floor(diff / DAY);
    return en ? `${n} days ago` : `${n} 天前`;
  }
  const d = new Date(ts);
  return en ? `${MONTHS_EN[d.getMonth()]} ${d.getDate()}` : `${d.getMonth() + 1}月${d.getDate()}日`;
}

function startOfDay(ts: number): number {
  const date = new Date(ts);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function isSameDay(a: number, b: number): boolean {
  return startOfDay(a) === startOfDay(b);
}

/** 聊天流里的日期分隔：今天 / 昨天 / 2026年12月7日 */
export function formatDayLabel(ts: number, options: { now?: number; locale?: DateLocale } = {}): string {
  const { now = Date.now(), locale = 'zh' } = options;
  const day = startOfDay(ts);
  const today = startOfDay(now);
  const ONE_DAY = 24 * 60 * 60 * 1000;
  const en = locale === 'en';

  if (day === today) return en ? 'Today' : '今天';
  if (day === today - ONE_DAY) return en ? 'Yesterday' : '昨天';

  const date = new Date(ts);
  return en
    ? `${MONTHS_EN[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
    : `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

export function truncate(text: string, max = 64): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

export function pluralTokens(n?: number): string {
  if (!n || n <= 0) return '';
  return n > 999 ? `${(n / 1000).toFixed(1)}k` : String(n);
}
