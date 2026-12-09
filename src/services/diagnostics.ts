import AsyncStorage from '@react-native-async-storage/async-storage';
import { createId } from '@/core/ids';

export interface DiagnosticEntry {
  id: string;
  at: number;
  message: string;
  stack?: string;
  source: 'boundary' | 'global';
}

const STORAGE_KEY = 'industrial-saccharin/diagnostics/v1';
const WEBHOOK_KEY = 'industrial-saccharin/diagnostics/webhook';
const MAX_ENTRIES = 50;
const DEFAULT_TIMEOUT_MS = 8000;

let entries: DiagnosticEntry[] = [];
let webhookUrl = '';
let loaded = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function persist() {
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries)).catch(() => {
    // 诊断日志写不进去也不应该影响主流程
  });
}

/** 启动时读一次；失败就当作空日志 */
export async function loadDiagnostics(): Promise<void> {
  if (loaded) return;
  try {
    const [raw, webhook] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEY),
      AsyncStorage.getItem(WEBHOOK_KEY),
    ]);
    if (raw) {
      const parsed = JSON.parse(raw) as DiagnosticEntry[];
      if (Array.isArray(parsed)) entries = parsed.slice(-MAX_ENTRIES);
    }
    if (webhook) webhookUrl = webhook;
  } catch {
    entries = [];
  }
  loaded = true;
  notify();
}

export function recordDiagnostic(error: unknown, source: DiagnosticEntry['source'] = 'boundary'): void {
  const err = error instanceof Error ? error : new Error(String(error));
  const entry: DiagnosticEntry = {
    id: createId('diag'),
    at: Date.now(),
    message: err.message || '未知错误',
    stack: err.stack?.slice(0, 2000),
    source,
  };
  entries = [...entries, entry].slice(-MAX_ENTRIES);
  persist();
  notify();
}

export function getDiagnostics(): DiagnosticEntry[] {
  return entries;
}

export function subscribeDiagnostics(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function clearDiagnostics(): Promise<void> {
  entries = [];
  notify();
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
}

/* --------------------------- 导出 / 上报 --------------------------- */

/** 导出为可读 JSON：只包含诊断条目，不含对话与密钥 */
export function exportDiagnostics(): string {
  return JSON.stringify(
    {
      app: 'industrial-saccharin',
      exportedAt: Date.now(),
      count: entries.length,
      entries,
    },
    null,
    2,
  );
}

export function getWebhookUrl(): string {
  return webhookUrl;
}

/** 配置上报地址；传空字符串即关闭上报 */
export async function setWebhookUrl(url: string): Promise<void> {
  webhookUrl = url.trim();
  try {
    if (webhookUrl) await AsyncStorage.setItem(WEBHOOK_KEY, webhookUrl);
    else await AsyncStorage.removeItem(WEBHOOK_KEY);
  } catch {
    // 配置写不进去时保留内存值即可
  }
  notify();
}

/**
 * 把当前日志 POST 到用户配置的地址。
 * 只发送诊断条目本身；没有配置地址或没有记录时直接返回失败原因。
 */
export async function reportDiagnostics(): Promise<{ ok: boolean; message: string }> {
  if (!webhookUrl) return { ok: false, message: '还没有配置上报地址。' };
  if (entries.length === 0) return { ok: false, message: '没有可上报的记录。' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'industrial-saccharin', exportedAt: Date.now(), entries }),
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false, message: `上报失败（HTTP ${response.status}）。` };
    return { ok: true, message: `已上报 ${entries.length} 条诊断记录。` };
  } catch {
    return { ok: false, message: '上报失败：请检查网络，或确认上报地址允许跨域。' };
  } finally {
    clearTimeout(timer);
  }
}
