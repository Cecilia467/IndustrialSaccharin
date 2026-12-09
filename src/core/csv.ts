import type { UsageEntry } from './types';

const HEADERS = [
  '时间',
  '日期',
  '模型',
  '接口',
  '会话',
  '输入 tokens',
  '缓存命中 tokens',
  '输出 tokens',
  '总 tokens',
  '耗时 ms',
];

/** CSV 单元格转义：含逗号/引号/换行时加引号，内部引号翻倍 */
export function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatDate(ts: number): string {
  const date = new Date(ts);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatTime(ts: number): string {
  const date = new Date(ts);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${formatDate(ts)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * 用量账本导出为 CSV。
 * 带 UTF-8 BOM，Excel 打开中文表头不乱码。
 */
export function usageToCsv(entries: UsageEntry[]): string {
  const rows = [HEADERS.join(',')];

  for (const entry of entries) {
    rows.push(
      [
        formatTime(entry.at),
        formatDate(entry.at),
        escapeCsvCell(entry.model || '未知模型'),
        escapeCsvCell(entry.providerId ?? ''),
        escapeCsvCell(entry.conversationId ?? ''),
        String(entry.inputTokens ?? ''),
        String(entry.cachedTokens ?? ''),
        String(entry.outputTokens ?? ''),
        String(entry.tokens),
        entry.latencyMs != null ? String(entry.latencyMs) : '',
      ].join(','),
    );
  }

  return `\uFEFF${rows.join('\r\n')}\r\n`;
}
