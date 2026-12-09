import { spawn } from 'node:child_process';
import { createReadStream, existsSync, rmSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';

/**
 * 启动性能基线：冷启动 3 次，采集 window.__PIS_STARTUP__。
 * 指标：init → store → render → ui-ready（首屏可交互）。
 */
const root = process.cwd();
const PORT = 4810;
const DEBUG_PORT = 9350;
const RUNS = 3;
const profile = path.join(root, '.edge-startup');
rmSync(profile, { recursive: true, force: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let file = path.join(root, 'dist', url === '/' ? 'index.html' : url);
  if (!existsSync(file) || statSync(file).isDirectory()) file = path.join(root, 'dist', 'index.html');
  res.setHeader(
    'Content-Type',
    file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html',
  );
  res.setHeader('Cache-Control', 'no-store');
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

const edge = spawn(
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-crash-reporter',
    '--disable-extensions',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--window-size=390,844',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

for (let i = 0; i < 80; i += 1) {
  try {
    if ((await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).ok) break;
  } catch {
    // 等待浏览器启动
  }
  await sleep(250);
}

const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));

let id = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    id += 1;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return result.result?.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});

const runs = [];
const navRuns = [];
for (let run = 1; run <= RUNS; run += 1) {
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?run=${run}` });
  let report = null;
  for (let i = 0; i < 100; i += 1) {
    report = await evaluate('window.__PIS_STARTUP__ ?? null');
    if (report?.ready) break;
    await sleep(100);
  }
  if (!report?.ready) {
    console.error(`第 ${run} 次没有拿到启动打点`);
    edge.kill();
    server.close();
    process.exit(1);
  }
  runs.push(report);
  const marks = Object.fromEntries(report.marks.map((item) => [item.name, item.ms]));
  const nav = await evaluate(`(() => {
    const entry = performance.getEntriesByType('navigation')[0];
    if (!entry || !entry.loadEventEnd) return null;
    return {
      ttfb: Math.round(entry.responseStart),
      dcl: Math.round(entry.domContentLoadedEventEnd),
      load: Math.round(entry.loadEventEnd),
    };
  })()`);
  navRuns.push(nav);
  console.log(
    `第 ${run} 次：ui-ready ${report.totalMs}ms`,
    JSON.stringify(marks),
    'nav',
    JSON.stringify(nav),
  );
}

const totals = runs.map((run) => run.totalMs).sort((a, b) => a - b);
const median = totals[Math.floor(totals.length / 2)];
console.log(`\n首屏可交互：min ${totals[0]}ms / median ${median}ms / max ${totals[totals.length - 1]}ms`);
const loads = navRuns.filter(Boolean).map((item) => item.load);
if (loads.length) {
  console.log(`页面 load：${loads.join(' / ')} ms（含网络与脚本解析）`);
}

edge.kill();
server.close();
// 浏览器退出时仍会占用 profile 目录，这里不删，交给 .gitignore 忽略
process.exit(0);
