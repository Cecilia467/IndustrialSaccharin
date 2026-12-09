import { spawn } from 'node:child_process';
import { createReadStream, existsSync, rmSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';

/**
 * 主题覆盖率检查（应用固定深色）：
 * 把所有合法文字颜色渲染出来取计算值，再检查每个文字元素的实际颜色是否落在深色 token 集合里。
 * 能抓出「对比度够、但颜色没走 token」的漏网之鱼。
 */
const root = process.cwd();
rmSync(path.join(root, '.edge-cover'), { recursive: true, force: true });
const PORT = 4799;
const DEBUG_PORT = 9343;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let file = path.join(root, 'dist', url === '/' ? 'index.html' : url);
  if (!existsSync(file) || statSync(file).isDirectory()) file = path.join(root, 'dist', 'index.html');
  res.setHeader(
    'Content-Type',
    file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html',
  );
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const edge = spawn(
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-crash-reporter',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${path.join(root, '.edge-cover')}`,
    '--no-first-run',
    '--window-size=420,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).ok) break;
  } catch {}
  await sleep(250);
}
const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));

let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    id += 1;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};
const clickAt = async (p) => {
  if (!p) return;
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', {
      type,
      x: p.x,
      y: p.y,
      button: 'left',
      clickCount: 1,
      buttons: type === 'mousePressed' ? 1 : 0,
    });
    await sleep(40);
  }
  await sleep(350);
};
const byText = (text) =>
  `(() => { const els=[...document.querySelectorAll('div,span')].filter(e=>(e.innerText||'').trim()===${JSON.stringify(text)} && e.children.length===0); const el=els[els.length-1]; if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`;
const byAria = (label) =>
  `(() => { const el=document.querySelector('[aria-label=${JSON.stringify(label)}]'); if(!el) return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`;

const TOKENS = [
  'foreground',
  'card-foreground',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary-foreground',
  'muted-foreground',
  'accent-foreground',
  'destructive',
  'destructive-foreground',
];

/** 用真实 token 类渲染一组探针，拿到当前 scheme 下的合法颜色 */
const PROBE = (tokens) => `(() => {
  const host = document.createElement('div');
  host.style.position = 'absolute';
  host.style.left = '-9999px';
  document.body.appendChild(host);
  const map = {};
  for (const token of ${JSON.stringify(tokens)}) {
    const el = document.createElement('div');
    el.className = 'text-' + token;
    el.textContent = 'x';
    host.appendChild(el);
    map[getComputedStyle(el).color] = token;
  }
  host.remove();
  return map;
})()`;

const SCAN = `(() => {
  const out = [];
  for (const el of document.querySelectorAll('div,span')) {
    if (el.children.length > 0) continue;
    const text = (el.innerText || '').trim();
    if (!text) continue;
    // 纯 emoji 不参与（字形颜色由字体决定）
    if (!/[\\p{L}\\p{N}\\u4e00-\\u9fa5]/u.test(text)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    out.push({ text: text.slice(0, 16), color: cs.color, cls: String(el.className).slice(0, 60) });
  }
  return out;
})()`;

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
await sleep(4000);

const collectScreens = async () => {
  const out = {};
  await clickAt(await evaluate(byText('对话')));
  await sleep(500);
  out.chats = await evaluate(SCAN);
  await clickAt(await evaluate(byText('糖精')));
  await sleep(800);
  out.chat = await evaluate(SCAN);
  await clickAt(await evaluate(byAria('更多')));
  await sleep(600);
  out.dialog = await evaluate(SCAN);
  await clickAt(await evaluate(byAria('关闭')));
  await sleep(300);
  await clickAt(await evaluate(byText('智能体')));
  await sleep(600);
  out.agents = await evaluate(SCAN);
  await clickAt(await evaluate(byText('设置')));
  await sleep(600);
  out.settings = await evaluate(SCAN);
  return out;
};

const probe = await evaluate(PROBE(TOKENS));
const screens = await collectScreens();

console.log('深色合法颜色：', JSON.stringify(probe));

const darkColors = new Set(Object.keys(probe));
const offPalette = [];
for (const [screen, items] of Object.entries(screens)) {
  for (const item of items) {
    if (!darkColors.has(item.color)) offPalette.push({ screen, ...item });
  }
}

console.log(`\n=== 颜色不属于深色 token 的文字：${offPalette.length} 处 ===`);
const seen = new Set();
for (const item of offPalette) {
  const key = item.color + item.cls;
  if (seen.has(key)) continue;
  seen.add(key);
  console.log(JSON.stringify(item));
}
console.log(`（去重后 ${seen.size} 类）`);

edge.kill();
server.close();
process.exit(0);
