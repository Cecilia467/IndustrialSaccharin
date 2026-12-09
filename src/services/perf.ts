/**
 * 轻量启动打点。
 *
 * 只在内存里记录几个关键节点，不引入任何依赖：
 *   init      模块加载（本文件被 import 的时刻）
 *   store     持久化状态 rehydrate 完成
 *   render    App 首次渲染
 *   ui-ready  首屏可交互（HydrationGate 放行）
 *
 * Web 端会把结果挂到 window.__PIS_STARTUP__，供 scripts/startup.mjs 采集；
 * 原生端仅保留在内存里，方便以后接入性能面板。
 */

type MarkName = 'init' | 'store' | 'render' | 'ui-ready';

interface StartMark {
  name: MarkName;
  at: number;
}

const canUsePerformance = typeof performance !== 'undefined' && typeof performance.now === 'function';

function now(): number {
  return canUsePerformance ? performance.now() : Date.now();
}

const startedAt = now();
const marks: StartMark[] = [];

export function mark(name: MarkName): void {
  if (marks.some((item) => item.name === name)) return;
  marks.push({ name, at: now() });
  publish();
}

export interface StartupReport {
  ready: boolean;
  totalMs: number;
  marks: Array<{ name: MarkName; ms: number }>;
}

export function getStartupReport(): StartupReport {
  const base = marks.find((item) => item.name === 'init')?.at ?? startedAt;
  const uiReady = marks.find((item) => item.name === 'ui-ready');
  return {
    ready: Boolean(uiReady),
    totalMs: Math.round((uiReady?.at ?? now()) - base),
    marks: marks.map((item) => ({ name: item.name, ms: Math.round(item.at - base) })),
  };
}

function publish(): void {
  if (typeof window === 'undefined') return;
  (window as unknown as { __PIS_STARTUP__?: StartupReport }).__PIS_STARTUP__ = getStartupReport();
}

mark('init');
