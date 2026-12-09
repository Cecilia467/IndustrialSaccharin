import { spawn } from 'node:child_process';
import { createReadStream, existsSync, rmSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';

/**
 * 界面审计（应用固定深色主题）。
 * 检查：文字对比度（WCAG AA）、触控目标尺寸、横向溢出。
 * 会走完整真实路径：建角色 → 开始对话 → 辅助/手动面板 → 设置 → 接口编辑。
 */
const DARK = process.argv.includes('--dark');
const root = process.cwd();
const PORT = DARK ? 4806 : 4805;
const DEBUG_PORT = DARK ? 9349 : 9348;
const PROFILE = path.join(root, DARK ? '.edge-audit-dark' : '.edge-audit');
rmSync(PROFILE, { recursive: true, force: true });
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
    `--user-data-dir=${PROFILE}`,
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
  if (!p) return false;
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
  return true;
};
const byText = (text) => `(() => {
  const els = [...document.querySelectorAll('div,span')].filter((e) => (e.innerText || '').trim() === ${JSON.stringify(text)});
  const el = els[els.length - 1];
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`;
const byAria = (label) => `(() => {
  const el = document.querySelector('[aria-label=${JSON.stringify(label)}]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`;
/** 模态页叠在 Tab 上时 DOM 里会有两个同名 aria-label，点最后一个可见的才是它自己 */
const clickAriaLast = async (label) => {
  const point = await evaluate(`(() => {
    const nodes = [...document.querySelectorAll('[aria-label=${JSON.stringify(label)}]')].filter(
      (el) => el.offsetParent !== null,
    );
    const el = nodes[nodes.length - 1];
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!point) throw new Error(`找不到可见的 aria-label：${label}`);
  await clickAt(point.x, point.y);
  await sleep(300);
};
const byPlaceholder = (fragment) => `(() => {
  const els = [...document.querySelectorAll('input,textarea')].filter((e) => (e.placeholder || '').includes(${JSON.stringify(fragment)}));
  const el = els[els.length - 1];
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`;

async function clickText(text) {
  const point = await evaluate(byText(text));
  if (!point) {
    const seen = await evaluate('document.body.innerText.slice(0, 240)');
    throw new Error(`找不到文本「${text}」，当前：${String(seen).replace(/\n/g, ' | ')}`);
  }
  await clickAt(point);
}

async function clickAria(label) {
  const point = await evaluate(byAria(label));
  if (!point) throw new Error(`找不到 aria-label「${label}」`);
  await clickAt(point);
}

const FILL_TEMPLATE = `(() => {
    const el = document.querySelector('[data-testid="__ID__"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    el.focus();
    el.select?.();
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`;

const fillById = async (id, text) => {
  const point = await evaluate(FILL_TEMPLATE.replace('__ID__', id));
  if (!point) throw new Error('找不到 testID：' + id);
  await clickAt(point.x, point.y);
  await send('Input.insertText', { text });
  await sleep(180);
};

async function fill(fragment, text) {
  const point = await evaluate(byPlaceholder(fragment));
  if (!point) throw new Error(`找不到输入框「${fragment}」`);
  await clickAt(point);
  await evaluate(
    `(() => { const el = [...document.querySelectorAll('input,textarea')].filter((e) => (e.placeholder || '').includes(${JSON.stringify(fragment)})).pop(); el.focus(); return true; })()`,
  );
  await send('Input.insertText', { text });
  await sleep(150);
}

const AUDIT = `(() => {
  const parse = (v) => { const m = String(v).match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b); const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]; return (hi + 0.05) / (lo + 0.05); };
  const bgOf = (el) => { let n = el; while (n) { const bg = parse(getComputedStyle(n).backgroundColor); if (bg && bg.a > 0.5) return bg; n = n.parentElement; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const vw = innerWidth, vh = innerHeight;
  const inScroller = (el) => { let n = el.parentElement; while (n) { const cs = getComputedStyle(n); if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true; n = n.parentElement; } return false; };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') return false;
    if (el.closest('[aria-hidden="true"]')) return false;
    return true;
  };

  const issues = [];
  const seen = new Set();
  for (const el of document.querySelectorAll('div,span')) {
    if (el.children.length > 0 || !visible(el) || inScroller(el)) continue;
    const text = (el.innerText || '').trim();
    if (!text || seen.has(el)) continue;
    seen.add(el);
    const rgb = parse(getComputedStyle(el).color);
    if (!rgb) continue;
    const ratio = contrast(rgb, bgOf(el));
    const size = parseFloat(getComputedStyle(el).fontSize);
    const min = size >= 18.66 ? 3 : 4.5;
    if (ratio < min) issues.push({ type: 'contrast', ratio: +ratio.toFixed(2), size, text: text.slice(0, 22) });
  }

  for (const el of document.querySelectorAll('[role="button"],[role="tab"],button,[aria-label]')) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 30 || r.height < 30) issues.push({ type: 'target', w: Math.round(r.width), h: Math.round(r.height), text: (el.getAttribute('aria-label') || el.innerText || '?').slice(0, 18) });
  }

  for (const el of document.querySelectorAll('div,span')) {
    if (el.children.length > 0 || !visible(el) || inScroller(el)) continue;
    const text = (el.innerText || '').trim();
    if (!text) continue;
    const r = el.getBoundingClientRect();
    if (r.right > vw + 2 || r.left < -2) issues.push({ type: 'overflow-x', text: text.slice(0, 18) });
  }

  return issues.slice(0, 30);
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

let total = 0;
const report = async (label) => {
  const issues = await evaluate(AUDIT);
  total += issues.length;
  console.log(`\n=== ${label}（深色）: ${issues.length} 个问题`);
  issues.slice(0, 10).forEach((i) => console.log('   ', JSON.stringify(i)));
  return issues;
};

// 应用固定深色主题，无需切换外观

// 建一个角色（应用不预置任何角色）
await clickText('智能体');
await sleep(600);
await report('智能体列表（空）');
await clickAria('新建智能体');
await sleep(800);
await fillById('agent-name', '糖精');
await fillById('agent-persona', '你在便利店上夜班，说话懒散，用短句，嘴硬心软。');
await clickText('保存');
await sleep(800);
await clickText('智能体');
await sleep(600);
await report('智能体列表');

await clickText('开始对话');
await sleep(900);
await report('聊天页');

await clickText('辅助');
await fillById('composer-input', '今天加班到十一点。');
await clickAria('发送');
await sleep(700);
await report('导演面板'); // ← 「按这个方向生成」就在这里

await clickText('暂不发送');
await sleep(500);
await clickText('手动');
await fillById('composer-input', '那你早点睡。');
await clickAria('发送');
await sleep(600);
await report('手动模式面板');

await clickAria('返回');
await sleep(600);
await clickText('设置');
await sleep(600);
await report('设置页');

await clickText('提示词');
await sleep(600);
await report('提示词设置');
await clickAria('返回');
await sleep(600);

await clickText('模型接口');
await sleep(600);
await report('接口列表');

await clickText('添加接口');
await sleep(800);
await report('接口编辑');
// 模态编辑器叠在 Tab 上，DOM 里有两个「返回」，点最后一个才是它自己那个
await clickAriaLast('返回');
await sleep(600);
await report('接口列表（返回后）');
await clickAriaLast('返回');
await sleep(600);
await report('设置页（返回后）');

console.log(`\n总计 ${total} 个问题${total === 0 ? ' ✓' : ' ✗'}`);

const exitCode = total === 0 ? 0 : 1;
edge.kill();
server.close();
process.exit(exitCode);
