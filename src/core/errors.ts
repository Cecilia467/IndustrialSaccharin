export type ApiErrorKind =
  'auth' | 'rate-limit' | 'quota' | 'network' | 'timeout' | 'server' | 'bad-request' | 'aborted' | 'unknown';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly detail?: string;
  /** 服务商要求的最短重试等待（毫秒），来自 Retry-After 头 */
  readonly retryAfterMs?: number;

  constructor(kind: ApiErrorKind, message: string, status?: number, detail?: string, retryAfterMs?: number) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.detail = detail;
    this.retryAfterMs = retryAfterMs;
  }
}

const STATUS_MESSAGE: Record<number, { kind: ApiErrorKind; message: string }> = {
  400: { kind: 'bad-request', message: '请求格式有误，请检查模型名与参数。' },
  401: { kind: 'auth', message: 'API Key 无效或已失效，请在「设置 → 接口」中重新填写。' },
  403: { kind: 'auth', message: '该 API Key 无权访问此模型或地区。' },
  404: { kind: 'bad-request', message: '接口地址或模型名不存在，请检查 Base URL 是否包含 /v1。' },
  408: { kind: 'timeout', message: '服务端响应超时，请稍后重试。' },
  413: { kind: 'bad-request', message: '上下文过长，请删除部分旧消息后重试。' },
  422: { kind: 'bad-request', message: '参数被拒绝，可能温度或 max_tokens 超出范围。' },
  500: { kind: 'server', message: '服务端发生错误，请稍后重试。' },
  502: { kind: 'server', message: '网关错误，请稍后重试。' },
  503: { kind: 'server', message: '服务暂不可用，请稍后重试。' },
  529: { kind: 'server', message: '服务过载，请稍后重试。' },
};

interface ProviderErrorInfo {
  code?: string;
  type?: string;
  message?: string;
}

/** 解析各家兼容协议的错误体：`error.code/message/type`、`code`、纯文本都兼容 */
export function parseProviderError(body?: string): ProviderErrorInfo {
  if (!body) return {};
  try {
    const json = JSON.parse(body) as {
      error?: { code?: string | number; message?: string; type?: string } | string;
      code?: string | number;
      message?: string;
      type?: string;
    };
    if (typeof json.error === 'string') return { message: json.error };
    const code = json.error?.code ?? json.code;
    return {
      code: code == null ? undefined : String(code),
      type: json.error?.type ?? json.type,
      message: json.error?.message ?? json.message,
    };
  } catch {
    return { message: body.slice(0, 300) };
  }
}

/** 智谱 BigModel / Z.AI 的错误码（429 / 402 / 403） */
const ZHIPU_QUOTA_CODES = new Set(['1113', '1304', '1308', '1309', '1310', '1311', '1313', '1315']);
const ZHIPU_OVERLOAD_CODES = new Set(['1305']);
const ZHIPU_RATE_CODES = new Set(['1302', '1303']);

const QUOTA_CODES = new Set([
  'insufficient_quota',
  'api_key_quota_exhausted',
  'usage_limit_exceeded',
  'billing_hard_limit_reached',
]);

const QUOTA_PATTERN =
  /quota|insufficient[_\s-]?balance|insufficient funds|balance|recharge|billing|payment|resource package|余额|欠费|充值|资源包|使用上限|额度|限额|套餐/i;
const OVERLOAD_PATTERN = /overload|overloaded|访问量过大|过载|temporarily unavailable|service unavailable/i;
const RATE_PATTERN =
  /rate[_\s-]?limit|too many requests|too many pending|concurrency|requests per minute|\brpm\b|速率限制|访问频率|频率|并发/i;

function codeLabel(info: ProviderErrorInfo): string {
  if (info.code) return `（${info.code}）`;
  if (info.type) return `（${info.type}）`;
  return '';
}

/**
 * 429 在多家里含义不同：智谱 1302 是并发/频率限制，1305 是平台过载，1113/1308 等才是额度或余额。
 * 之前统一提示「限流或余额不足」，会让免费模型用户误以为自己欠费。
 */
function classify429(info: ProviderErrorInfo, retryAfterMs?: number): ApiError {
  const haystack = `${info.code ?? ''} ${info.type ?? ''} ${info.message ?? ''}`;
  const label = codeLabel(info);
  const detail = info.message;

  if (
    ZHIPU_QUOTA_CODES.has(info.code ?? '') ||
    QUOTA_CODES.has((info.code ?? '').toLowerCase()) ||
    QUOTA_PATTERN.test(haystack)
  ) {
    return new ApiError(
      'quota',
      `服务商额度或余额不足${label}，请检查账户余额、套餐限额或更换 API Key。`,
      429,
      detail,
      retryAfterMs,
    );
  }

  if (ZHIPU_OVERLOAD_CODES.has(info.code ?? '') || OVERLOAD_PATTERN.test(haystack)) {
    return new ApiError('server', `模型当前访问量过大${label}，请稍后重试。`, 429, detail, retryAfterMs);
  }

  if (ZHIPU_RATE_CODES.has(info.code ?? '') || RATE_PATTERN.test(haystack)) {
    return new ApiError(
      'rate-limit',
      `请求频率或并发受限${label}，请等待几秒再试；免费模型通常只允许 1 个并发请求。`,
      429,
      detail,
      retryAfterMs,
    );
  }

  return new ApiError(
    'rate-limit',
    `请求被限流（HTTP 429）${label}，请稍后重试。`,
    429,
    detail,
    retryAfterMs,
  );
}

export function describeHttpError(status: number, body?: string, retryAfterMs?: number): ApiError {
  const info = parseProviderError(body);
  const detail = info.message;
  const haystack = `${info.code ?? ''} ${info.type ?? ''} ${info.message ?? ''}`;

  if (status === 429) return classify429(info, retryAfterMs);

  if (status === 402) {
    return new ApiError('quota', '账户消费额度已达上限，请调整限额或稍后重试。', 402, detail, retryAfterMs);
  }

  if (status === 403 && QUOTA_PATTERN.test(haystack)) {
    return new ApiError(
      'quota',
      '账户余额或额度不足，请充值或检查套餐限额后重试。',
      403,
      detail,
      retryAfterMs,
    );
  }

  const mapped = STATUS_MESSAGE[status];
  if (mapped) {
    return new ApiError(mapped.kind, mapped.message, status, detail, retryAfterMs);
  }
  if (status >= 500) {
    return new ApiError('server', `服务端返回 ${status}，请稍后重试。`, status, detail, retryAfterMs);
  }
  return new ApiError('unknown', `请求失败（HTTP ${status}）。`, status, detail, retryAfterMs);
}

/** 解析 Retry-After：秒数或 HTTP 日期；上限 10s，避免把界面卡住 */
export function parseRetryAfter(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(10_000, Math.round(seconds * 1000));
  const date = Date.parse(value);
  if (!Number.isNaN(date)) return Math.min(10_000, Math.max(0, date - Date.now()));
  return undefined;
}

export function describeThrown(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof Error) {
    if (error.name === 'AbortError') return new ApiError('aborted', '已取消。');
    const message = error.message || '';
    if (/abort/i.test(message)) return new ApiError('aborted', '已取消。');
    if (/network|fetch|failed to fetch|load failed/i.test(message)) {
      return new ApiError(
        'network',
        '无法连接服务器：请检查网络、代理或 Base URL 是否可访问。',
        undefined,
        message,
      );
    }
    if (/timeout/i.test(message)) return new ApiError('timeout', '请求超时。', undefined, message);
    return new ApiError('unknown', message || '未知错误。', undefined, message);
  }
  return new ApiError('unknown', '未知错误。');
}
