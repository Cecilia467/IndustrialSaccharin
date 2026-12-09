import { spawn } from 'node:child_process';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import path from 'node:path';

/**
 * 端到端验证：本地假模型（OpenAI + Anthropic 两种流式协议）+ 真浏览器点完整流程。
 * 断言点：流式增量渲染、token/耗时元信息、错误态、两种协议都通。
 */
const root = process.cwd();
rmSync(path.join(root, '.edge-e2e'), { recursive: true, force: true });
const APP_PORT = 4794;
const MOCK_PORT = 4800;
const DEBUG_PORT = 9338;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DOWNLOAD_DIR = path.join(root, '.downloads');
rmSync(DOWNLOAD_DIR, { recursive: true, force: true });
mkdirSync(DOWNLOAD_DIR, { recursive: true });

const REPLY = [
  '嗯，',
  '十一点才下班',
  '，',
  '地铁上',
  '全是人',
  '也挺正常的。',
  '你',
  '吃',
  '饭',
  '了',
  '吗？',
];
let openAiStreamCount = 0;
let lastStreamBody = null;
let rateLimitCount = 0;

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
    });
    req.on('end', () => resolve(data));
  });
}

// ---------- 假模型 ----------
const mock = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,GET,OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const bodyRaw = await readBody(req);
  const body = bodyRaw ? JSON.parse(bodyRaw) : {};
  console.log(`[mock] ${req.method} ${req.url} model=${body.model ?? '-'} stream=${body.stream ?? '-'}`);

  if (req.url.includes('/chat/completions')) {
    // 429 分类：模型名带 rate-limit- 前缀时，前两次返回 1302（并发受限），之后成功
    if (body.model?.startsWith('rate-limit-')) {
      rateLimitCount += 1;
      if (rateLimitCount <= 2) {
        res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '1' });
        res.end(
          JSON.stringify({
            error: { code: '1302', message: '您的账户已达到速率限制，请您控制请求频率' },
          }),
        );
        return;
      }
      body.model = body.model.slice('rate-limit-'.length);
    }

    if (body.model?.startsWith('quota-')) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: { code: '1113', message: 'Insufficient balance or no resource package.' },
        }),
      );
      return;
    }

    if (body.stream) {
      openAiStreamCount += 1;
      lastStreamBody = body;
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      const incoming = (body.messages ?? []).map((item) => String(item.content ?? '')).join(' ');
      const parts = incoming.includes('markdown')
        ? [
            '**加粗**',
            ' 和 `行内代码`\n\n',
            '```js\n',
            'const a = 1;\n',
            '```\n\n',
            '[示例链接](https://example.com)',
          ]
        : REPLY;
      for (const part of parts) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: part } }] })}\n\n`);
        await sleep(80);
      }
      res.write(
        `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 42, completion_tokens: 18, prompt_tokens_details: { cached_tokens: 20 } } })}\n\n`,
      );
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        choices: [{ message: { content: 'pong' } }],
        usage: { prompt_tokens: 5, completion_tokens: 1 },
      }),
    );
    return;
  }

  if (req.url.includes('/v1/messages')) {
    if (body.stream) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      res.write(
        `event: message_start\ndata: ${JSON.stringify({ type: 'message_start', message: { usage: { input_tokens: 30, output_tokens: 0 } } })}\n\n`,
      );
      for (const part of REPLY) {
        res.write(
          `event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: part } })}\n\n`,
        );
        await sleep(80);
      }
      res.write(
        `event: message_delta\ndata: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 21 } })}\n\n`,
      );
      res.write(`event: message_stop\ndata: ${JSON.stringify({ type: 'message_stop' })}\n\n`);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        content: [{ type: 'text', text: 'pong' }],
        usage: { input_tokens: 5, output_tokens: 1 },
      }),
    );
    return;
  }

  res.writeHead(404);
  res.end('not found');
});
await new Promise((r) => mock.listen(MOCK_PORT, '127.0.0.1', r));

// ---------- 静态站点 ----------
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
await new Promise((r) => server.listen(APP_PORT, '127.0.0.1', r));

// ---------- 浏览器 ----------
const edge = spawn(
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-crash-reporter',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${path.join(root, '.edge-e2e')}`,
    '--no-first-run',
    '--hide-scrollbars',
    '--force-device-scale-factor=2',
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
  if (r.result?.exceptionDetails) {
    const exc = r.result.exceptionDetails.exception;
    const desc = exc?.description ?? exc?.value ?? JSON.stringify(exc);
    throw new Error('evaluate 异常: ' + String(desc).split('\n').slice(0, 4).join(' / '));
  }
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
  await sleep(300);
  return true;
};
const byText = (text, which = 'last') =>
  `(() => { const pickFirst=${which === 'first'}; const els=[...document.querySelectorAll('div,span')].filter(e=>(e.innerText||'').trim()===${JSON.stringify(text)} && e.children.length===0); const el=(pickFirst?els[0]:els[els.length-1]); if(!el) return null; el.scrollIntoView({ block: 'center' }); const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`;
const clickTextFirst = async (text) => clickAt(await evaluate(byText(text, 'first')));
const byAria = (label) =>
  `(() => { const el=document.querySelector('[aria-label=${JSON.stringify(label)}]'); if(!el) return null; el.scrollIntoView({ block: 'center' }); const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`;
const byPlaceholder = (fragment) =>
  `(() => { const els=[...document.querySelectorAll('input,textarea')].filter(e=>(e.placeholder||'').includes(${JSON.stringify(fragment)})); const el=els[els.length-1]; if(!el) return null; el.scrollIntoView({ block: 'center' }); const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`;

const FILL_TEMPLATE = `(() => {
    const el = document.querySelector('[data-testid="__ID__"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    el.focus();
    el.select?.();
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`;

const readById = (id) =>
  evaluate(`document.querySelector('[data-testid=${JSON.stringify(id)}]')?.value ?? null`);

/** 填输入框并校验落值；CDP 的 insertText 偶发丢失，失败就重试 */
const fillById = async (id, text) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    const point = await evaluate(FILL_TEMPLATE.replace('__ID__', id));
    if (!point) throw new Error('找不到 testID：' + id);
    await clickAt(point.x, point.y);
    await send('Input.insertText', { text });
    await sleep(200);
    const value = await readById(id);
    if (value === text) return;
    // 没填上：全选清空后重来
    await evaluate(
      `(() => { const el = document.querySelector('[data-testid=${JSON.stringify(id)}]'); el?.focus(); el?.select?.(); return true; })()`,
    );
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', code: 'KeyA', modifiers: 2 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', modifiers: 2 });
    await sleep(100);
  }
  throw new Error(`输入框 ${id} 填充失败（重试 3 次）`);
};

async function fill(fragment, text) {
  const point = await evaluate(byPlaceholder(fragment));
  if (!point) throw new Error(`找不到输入框 ${fragment}`);
  await clickAt(point);
  await evaluate(
    `(() => { const el=[...document.querySelectorAll('input,textarea')].filter(e=>(e.placeholder||'').includes(${JSON.stringify(fragment)})).pop(); el.focus(); el.select?.(); return true; })()`,
  );
  await send('Input.insertText', { text });
  await sleep(120);
}

/** 设置首页 → 某个分组（模型接口 / 功能 / 外观 / 生成 / 用量 / 数据 / 关于） */
async function openSettings(section) {
  await clickText('设置');
  await sleep(600);
  if (section) {
    await clickText(section);
    await sleep(600);
  }
}

/** 从设置子页回到设置首页 */
async function backToSettings() {
  await clickAt(await evaluate(byAria('返回')));
  await sleep(600);
}

/** 回根再点底部 Tab：设置子页是栈页面，会盖住 Tab 栏 */
async function gotoTab(label) {
  await send('Page.navigate', { url: `http://127.0.0.1:${APP_PORT}/` });
  await sleep(1600);
  await clickText(label);
  await sleep(700);
}

async function waitForText(text, timeout = 6000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const found = await evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);
    if (found) return true;
    await sleep(200);
  }
  throw new Error(`等待文本超时：${text}`);
}

async function clickText(text) {
  // RN-Web 首帧渲染慢时 Tab 可能还没挂稳，找不到就多等几轮
  for (let attempt = 0; attempt < 10; attempt++) {
    const point = await evaluate(byText(text));
    if (point) {
      await clickAt(point);
      return;
    }
    await sleep(400);
  }
  const seen = await evaluate(`(() => {
    const all = [...document.querySelectorAll('div,span')].filter((e) => (e.innerText || '').includes(${JSON.stringify(text)}));
    const exact = all.filter((e) => (e.innerText || '').trim() === ${JSON.stringify(text)});
    const leaves = exact.filter((e) => e.children.length === 0);
    const detail = exact.slice(0, 4).map((e) => e.tagName + '#kids' + e.children.length + '[' + (e.innerText || '').slice(0, 12) + ']').join(' | ');
    return 'all=' + all.length + ' exact=' + exact.length + ' leaves=' + leaves.length + ' :: ' + detail + ' :: ' + document.body.innerText.slice(0, 300);
  })()`);
  throw new Error(`找不到可点文本「${text}」，当前页面：${String(seen).replace(/\n/g, ' | ')}`);
}

async function shot(name) {
  const response = await send('Page.captureScreenshot', { format: 'png' });
  const data = response.result?.data ?? response.data;
  if (!data) throw new Error('截图数据为空');
  writeFileSync(path.join(root, 'screenshots', `${name}.png`), Buffer.from(data, 'base64'));
  console.log(`  📸 ${name}.png`);
}

const results = [];
const check = (label, condition, detail = '') => {
  results.push({ label, ok: Boolean(condition), detail });
  console.log(`${condition ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
};

await send('Page.enable');
await send('Runtime.enable');
await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOAD_DIR });
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});
await send('Page.navigate', { url: `http://127.0.0.1:${APP_PORT}/` });
await sleep(8000);

// 0. 先创建一个智能体（应用不再内置任何角色）
await clickText('智能体');
await waitForText('暂无智能体');
await clickAt(await evaluate(byAria('新建智能体')));
await waitForText('外观与身份');
await fillById('agent-name', '糖精');
await fillById('agent-persona', '你在便利店上夜班，说话懒散，用短句，嘴硬心软。');
await clickText('保存');
await sleep(800);
await clickText('智能体');
await waitForText('开始对话');
console.log('✓ 智能体创建成功');

// 1. 配置 OpenAI 兼容接口
await openSettings('模型接口');
await waitForText('添加接口');
await clickText('添加接口').catch(() => clickText('再添加一个接口'));
await waitForText('显示名称');
await fillById('provider-label', '本地假模型');
await fillById('provider-base-url', `http://127.0.0.1:${MOCK_PORT}/v1`);
await fillById('provider-key', 'sk-test-123456');
await fillById('provider-model', 'mock-chat');
await shot('15-provider-filled');
await clickText('保存');
await waitForText('模型接口');
const providerSaved = await evaluate(`document.body.innerText.includes('本地假模型')`);
check('接口保存成功', providerSaved);

// 2. 测试连接按钮
await clickText('本地假模型');
await waitForText('显示名称');
await clickText('测试连接');
await sleep(1500);
const testOk = await evaluate(`document.body.innerText.includes('连接正常')`);
check('测试连接走通非流式请求', testOk);
await shot('16-provider-test');
await clickAt(await evaluate(byAria('返回')));
await sleep(600);

// 3. 自动模式流式对话
await gotoTab('智能体');
await sleep(600);
await clickText('开始对话');
await sleep(1000);
await clickText('自动');
await fillById('composer-input', '今天加班到十一点，地铁上全是人。');
await clickAt(await evaluate(byAria('发送')));
await sleep(400);
await shot('17-streaming');
const midStream = await evaluate(
  `document.body.innerText.includes('正在输入') || document.body.innerText.includes('生成中') || document.body.innerText.includes('▍')`,
);
check('生成过程中有流式状态', midStream);

await sleep(1800);
const streamed = await evaluate(`document.body.innerText`);
check(
  '流式回复完整落地',
  streamed.includes('地铁上') && streamed.includes('吃饭'),
  streamed.slice(-80).replace(/\n/g, ' '),
);
check('显示 token 用量', /tok/.test(streamed));
await shot('18-stream-done');

// 3.5 Markdown 渲染：粗体 / 行内代码 / 代码块复制 / 链接
await fillById('composer-input', 'markdown 测试');
await clickAt(await evaluate(byAria('发送')));
await sleep(2200);
const markdownState = await evaluate(`(() => {
  const nodes = [...document.querySelectorAll('div,span')];
  const bold = nodes.find((el) => (el.innerText || '').trim() === '加粗' && el.children.length === 0);
  const link = nodes.find((el) => (el.innerText || '').trim() === '示例链接' && el.children.length === 0);
  const copy = document.querySelector('[aria-label="复制代码"]');
  return {
    boldWeight: bold ? getComputedStyle(bold).fontWeight : null,
    linkRole: link ? link.getAttribute('role') : null,
    hasCopy: Boolean(copy),
    hasCode: (document.body.innerText || '').includes('const a = 1;'),
  };
})()`);
check('Markdown 粗体渲染', Number(markdownState.boldWeight) >= 600, String(markdownState.boldWeight));
check('Markdown 代码块渲染', markdownState.hasCode && markdownState.hasCopy);
check('Markdown 链接可点', markdownState.linkRole === 'link', String(markdownState.linkRole));
await shot('18b-markdown');

// 4. P0：长按重新生成
const byContains = (text) => `(() => {
  const els = [...document.querySelectorAll('div,span')].filter(
    (e) => (e.innerText || '').includes(${JSON.stringify(text)}) && e.children.length === 0,
  );
  const el = els[els.length - 1];
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`;

const byTestId = (id) => `(() => {
  const el = document.querySelector('[data-testid=${JSON.stringify(id)}]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`;

async function longPress(point) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y, button: 'left' });
  await send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: point.x,
    y: point.y,
    button: 'left',
    clickCount: 1,
    buttons: 1,
  });
  await sleep(700);
  await send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: point.x,
    y: point.y,
    button: 'left',
    clickCount: 1,
    buttons: 0,
  });
  await sleep(500);
}

const replyPoint = await evaluate(byContains('示例链接'));
await longPress(replyPoint);
const actionsText = await evaluate('document.body.innerText');
check('长按消息弹出操作菜单', actionsText.includes('重新生成') && actionsText.includes('复制'));
await clickText('重新生成');
await sleep(2400);
const regenerated = await evaluate('document.body.innerText');
check('重新生成触发新的模型请求', openAiStreamCount >= 2, `stream 请求数=${openAiStreamCount}`);
check('重新生成后仍有完整回复', regenerated.includes('示例链接'), regenerated.slice(-40).replace(/\n/g, ' '));

// 5. P0：重命名
await clickAt(await evaluate(byAria('更多')));
await sleep(500);
await clickText('重命名对话');
await sleep(400);
await fillById('rename-input', '夜班复盘');
const renameValue = await evaluate(`document.querySelector('[data-testid="rename-input"]')?.value`);
console.log('   rename input value:', renameValue);
await clickText('保存');
await sleep(500);
await clickAt(await evaluate(byAria('返回')));
await sleep(700);
const listText = await evaluate('document.body.innerText');
check('重命名后列表标题更新', listText.includes('夜班复盘'), listText.slice(0, 70).replace(/\n/g, ' | '));

// 6. P0：停止生成标记
await clickText('开始对话');
await sleep(900);
await fillById('composer-input', '再讲一句。');
await clickAt(await evaluate(byAria('发送')));
await sleep(250);
await clickAt(await evaluate(byAria('停止生成')));
await sleep(600);
const stoppedText = await evaluate('document.body.innerText');
check('停止后标记「已停止」', stoppedText.includes('已停止'), stoppedText.slice(-80).replace(/\n/g, ' '));
await shot('20-stopped');
// 6.5 P0：编辑并重发
const userPoint = await evaluate(byContains('再讲一句'));
await longPress(userPoint);
await clickText('编辑并重发');
await sleep(400);
await fillById('edit-message-input', '换个话题吧。');
await clickText('保存');
await sleep(2400);
check('编辑并重发触发新请求', openAiStreamCount >= 3, String(openAiStreamCount));
const editedText = await evaluate('document.body.innerText');
check('编辑后的内容已替换', editedText.includes('换个话题吧'));

// 7. P0：上下文条数设置
await clickAt(await evaluate(byAria('返回')));
await sleep(700);
await openSettings('生成');
await clickText('20');
await sleep(400);
await sleep(500);
const savedLimit = await evaluate(`(() => {
  try { return JSON.parse(localStorage.getItem('industrial-saccharin/state/v1')).state.contextLimit; } catch { return null; }
})()`);
check('上下文条数可切换到 20', savedLimit === 20, String(savedLimit));

// 导出备份会触发浏览器下载（设置 → 数据）
await backToSettings();
await openSettings('数据');
await clickText('导出备份');
await sleep(1500);
const downloaded = readdirSync(DOWNLOAD_DIR);
check('导出备份生成文件', downloaded.length > 0, downloaded.join(', '));
// 备份必须带上接口配置与全部全局设置（换机不用重配）
const backupFile = downloaded
  .filter((file) => file.startsWith('industrial-saccharin-backup'))
  .sort()
  .at(-1);
let backupJson = {};
try {
  backupJson = JSON.parse(backupFile ? readFileSync(path.join(DOWNLOAD_DIR, backupFile), 'utf8') : '{}');
} catch {
  backupJson = {};
}
check(
  '导出备份包含接口与全部设置',
  Array.isArray(backupJson.providers) &&
    backupJson.providers.length >= 1 &&
    Boolean(backupJson.settings) &&
    typeof backupJson.settings.contextLimit === 'number',
  `providers=${backupJson.providers?.length ?? 0} settings=${backupJson.settings ? 'yes' : 'no'}`,
);
// 7.5 粘贴导入（补上文件选择器无法自动化的路径）
const longMessages = Array.from({ length: 45 }, (_, index) => ({
  id: `long_${index + 1}`,
  conversationId: 'conv_long',
  role: index % 2 === 0 ? 'user' : 'assistant',
  content: `第 ${index + 1} 条`,
  // 必须是过去的时间：lastReadAt 是 Date.now()，未来时间戳会让未读永远清不掉
  createdAt: Date.now() - (45 - index) * 60_000,
  status: 'done',
  meta: { mode: 'auto' },
}));
const pasteJson = JSON.stringify({
  kind: 'industrial-saccharin/backup',
  version: 2,
  exportedAt: Date.now(),
  providers: [],
  agents: [
    {
      id: 'agent_imported',
      name: '导入测试',
      gender: 'unspecified',
      tagline: '',
      persona: '这是通过粘贴 JSON 导入的测试角色。',
      greeting: '',
      temperature: 0.7,
      defaultMode: 'auto',
      createdAt: 0,
      updatedAt: 0,
    },
  ],
  conversations: [
    {
      id: 'conv_long',
      agentId: 'agent_imported',
      title: '长会话分页测试',
      mode: 'auto',
      messages: longMessages,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pinned: false,
      lastReadAt: 1,
    },
  ],
  usageLog: [],
});
await clickText('粘贴导入');
await sleep(400);
await fillById('backup-json-input', pasteJson);
await clickText('导入');
await sleep(700);
const importText = await evaluate('document.body.innerText');
check(
  '粘贴导入按 id 合并成功',
  importText.includes('导入了 1 个智能体'),
  importText.slice(-90).replace(/\n/g, ' '),
);
await clickText('确定');
await sleep(300);

// 7.6 消息分页：长会话默认只渲染最近 30 条
await gotoTab('聊天');
await sleep(700);
// 首页标题与接口横幅只显示面向聊天的名称
const homeText = await evaluate('document.body.innerText');
check(
  '首页标题显示「聊天」',
  homeText.includes('聊天') && !homeText.includes('工业糖精'),
  homeText.slice(0, 80).replace(/\n/g, ' '),
);
check(
  '首页接口横幅只显示通道名',
  homeText.includes('当前接口：本地假模型') && !homeText.includes('mock-chat'),
  homeText.slice(0, 80).replace(/\n/g, ' '),
);
const hasUnreadBadgeNode = await evaluate(`Boolean(document.querySelector('[data-testid^="unread-"]'))`);
check('首页不包含未读角标区域', !hasUnreadBadgeNode);
await clickText('长会话分页测试');
await sleep(900);
const beforeLoad = await evaluate('document.body.innerText');
check(
  '长会话默认只渲染最近一页',
  beforeLoad.includes('加载更早的 15 条') && !beforeLoad.includes('第 1 条'),
  beforeLoad.slice(-80).replace(/\n/g, ' '),
);
await clickText('加载更早的 15 条');
await sleep(800);
const afterLoad = await evaluate('document.body.innerText');
check('加载更早后能看到最早的消息', afterLoad.includes('第 1 条'));
await shot('24-pagination');
await clickAt(await evaluate(byAria('返回')));
await sleep(600);
const unreadNodeAfterOpen = await evaluate(`Boolean(document.querySelector('[data-testid^="unread-"]'))`);
check('返回会话列表后不渲染未读徽标', !unreadNodeAfterOpen);

// 7.7 全量消息搜索
await clickText('聊天');
await sleep(600);
await fillById('chat-search', '地铁');
await sleep(700);
const searchState = await evaluate(`(() => {
  const rows = document.querySelectorAll('[data-testid="search-result"]');
  return { rows: rows.length, text: document.body.innerText };
})()`);
check(
  '搜索命中历史消息',
  searchState.rows >= 1 && searchState.text.includes('处命中'),
  `结果 ${searchState.rows} 条`,
);
await shot('25-search');

const firstResult = await evaluate(`(() => {
  const el = document.querySelector('[data-testid="search-result"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
await clickAt(firstResult);
await sleep(900);
const focusText = await evaluate('document.body.innerText');
const hasHeader = await evaluate(`Boolean(document.querySelector('[data-testid="chat-header"]'))`);
check('从搜索跳转到命中消息', focusText.includes('地铁') && hasHeader);
await clickAt(await evaluate(byAria('返回')));
await sleep(500);
await fillById('chat-search', '');
await sleep(300);

await shot('21-settings-usage');

// 8. Anthropic 协议
await clickAt(await evaluate(byAria('返回')));
await sleep(700);
await openSettings('模型接口');
await clickText('添加接口').catch(() => clickText('再添加一个接口'));
await waitForText('显示名称');
await clickText('Anthropic');
await fillById('provider-label', '假 Claude');
await fillById('provider-base-url', `http://127.0.0.1:${MOCK_PORT}`);
await fillById('provider-key', 'sk-ant-test-123456');
await fillById('provider-model', 'claude-mock');
await clickText('保存');
await sleep(1200);
await clickText('设为默认');
await sleep(500);
await gotoTab('智能体');
await sleep(600);
await clickText('开始对话');
await sleep(900);
await fillById('composer-input', '那你路上小心。');
await clickAt(await evaluate(byAria('发送')));
await sleep(2400);
const anthropicText = await evaluate(`document.body.innerText`);
check('Anthropic 协议流式可用', anthropicText.includes('吃饭'), anthropicText.slice(-60).replace(/\n/g, ' '));
await shot('19-anthropic-stream');

// 8.5 会话内切换接口 + 换参数重跑
await clickAt(await evaluate(byAria('更多')));
await sleep(500);
await clickAt(await evaluate(byContains('本次对话接口')));
await sleep(500);
await clickText('本地假模型');
await sleep(800);
const providerFooter = await evaluate('document.body.innerText');
check(
  '会话内切换接口生效（只显示通道名，不露模型名）',
  providerFooter.includes('本地假模型') && !providerFooter.includes('mock-chat'),
  providerFooter.slice(-60).replace(/\n/g, ' '),
);

const replyPoint2 = await evaluate(byContains('吃饭'));
await longPress(replyPoint2);
await sleep(400);
await clickText('换参数重跑');
await sleep(500);
const sliderPoint = await evaluate(`(() => {
  const el = document.querySelector('[aria-label="重跑温度"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width * 0.2, y: r.y + r.height / 2 };
})()`);
await clickAt(sliderPoint);
await sleep(300);
await clickText('生成');
await sleep(2200);
check('换参数重跑使用所选接口', lastStreamBody?.model === 'mock-chat', String(lastStreamBody?.model));
check(
  '换参数重跑使用新温度',
  typeof lastStreamBody?.temperature === 'number' && lastStreamBody.temperature < 0.8,
  String(lastStreamBody?.temperature),
);
await shot('27-regen-params');

// 8.6 多选批量删除
await clickAt(await evaluate(byAria('返回')));
await sleep(600);
await clickText('聊天');
await sleep(600);
await clickAt(await evaluate(byAria('选择会话')));
await sleep(400);
await clickText('全选');
await sleep(300);
const selectedText = await evaluate('document.body.innerText');
check('多选模式显示已选数量', /已选 \d+/.test(selectedText), selectedText.slice(-50).replace(/\n/g, ' '));
await clickText('删除所选');
await sleep(400);
await clickText('删除');
await sleep(900);
const emptyText = await evaluate('document.body.innerText');
check('批量删除后会话清空', emptyText.includes('暂无对话'), emptyText.slice(-50).replace(/\n/g, ' '));
await shot('28-batch-delete');

// 4.5 P0：429 错误分类 + 自动重试（免费模型并发受限的可自愈路径）
await gotoTab('设置');
await openSettings('模型接口');
await clickText('添加接口').catch(() => clickText('再添加一个接口'));
await waitForText('显示名称');
await fillById('provider-label', '限流假模型');
await fillById('provider-base-url', `http://127.0.0.1:${MOCK_PORT}/v1`);
await fillById('provider-key', 'sk-test-123456');
await fillById('provider-model', 'rate-limit-mock-chat');
await clickText('保存');
await sleep(1200);
await clickText('设为默认');
await sleep(600);
await gotoTab('智能体');
await sleep(600);
await clickText('开始对话');
await sleep(900);
await fillById('composer-input', '限流重试测试');
await clickAt(await evaluate(byAria('发送')));
// 两次 1302 + 退避 1.5s/3s + 生成时间，留足窗口
await sleep(9000);
const rateLimitText = await evaluate('document.body.innerText');
check(
  '并发 429（1302）自动重试后成功',
  rateLimitText.includes('地铁上') && !rateLimitText.includes('速率限制'),
  rateLimitText.slice(-80).replace(/\n/g, ' '),
);
await shot('18c-rate-limit-retry');

// 额度类 429：不重试，直接明确提示余额问题
await gotoTab('设置');
await openSettings('模型接口');
await clickText('限流假模型');
await waitForText('显示名称');
await fillById('provider-model', 'quota-mock-chat');
await clickText('保存');
await sleep(1200);
await gotoTab('智能体');
await sleep(600);
await clickText('开始对话');
await sleep(900);
await fillById('composer-input', '余额不足测试');
await clickAt(await evaluate(byAria('发送')));
await sleep(2500);
const quotaText = await evaluate('document.body.innerText');
check(
  '额度 429（1113）明确提示余额问题',
  quotaText.includes('余额') || quotaText.includes('额度'),
  quotaText.slice(-80).replace(/\n/g, ' '),
);
await shot('18d-quota-429');

// 导演方向新格式：system 不含方向、最后一条 user 消息带标记
await gotoTab('设置');
await openSettings('模型接口');
await clickText('限流假模型');
await waitForText('显示名称');
await fillById('provider-model', 'mock-chat');
await clickText('保存');
await sleep(1200);
// 「限流假模型」此时已是默认接口（没有「设为默认」按钮），
// byText 取最后一个匹配会点到「假 Claude」的按钮上，这里必须取第一个。
await clickTextFirst('设为默认');
await sleep(600);
await gotoTab('智能体');
await sleep(600);
await clickText('开始对话');
await sleep(900);
await clickText('辅助');
await fillById('composer-input', '导演方向检查');
await clickAt(await evaluate(byAria('发送')));
await sleep(900);
await fillById('director-input', '冷淡一点');
await clickText('按这个方向生成');
await sleep(2400);
const directionBody = lastStreamBody;
check(
  '导演方向追加在用户消息末尾',
  Boolean(directionBody) &&
    String(directionBody.messages?.at(-1)?.content ?? '').includes('〔本轮导演方向〕冷淡一点'),
  String(directionBody?.messages?.at(-1)?.content ?? '').slice(-60),
);
check(
  'system prompt 不含本轮方向（可命中前缀缓存）',
  Boolean(directionBody) && !String(directionBody.system ?? '').includes('冷淡一点'),
);

// 5. 深色主题：应用固定深色，无需切换
await clickAt(await evaluate(byAria('返回')));
await sleep(500);
await gotoTab('智能体');
await sleep(500);
await clickText('开始对话');
await sleep(800);
await shot('20-dark-chat');

// 9. 用量账本：清空对话后仍然保留
const readUsage = () =>
  evaluate(`(() => {
  const candidates = [...document.querySelectorAll('div')].filter((d) => {
    const text = d.innerText || '';
    return text.includes('总计') && text.includes('tok');
  });
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
  return candidates[0].innerText.replace(/\\s+/g, ' ');
})()`);

await clickAt(await evaluate(byAria('返回')));
await sleep(600);
await openSettings('用量');
await sleep(800);
const usageBefore = await readUsage();
check(
  '用量账本记录了生成',
  Boolean(usageBefore) && usageBefore.includes('总计'),
  String(usageBefore).slice(0, 70),
);

await backToSettings();
await openSettings('数据');
await clickText('清空所有对话');
await sleep(500);
await clickText('清空');
await sleep(900);
await backToSettings();
await openSettings('用量');
await sleep(600);
const usageAfter = await readUsage();
check(
  '清空对话后用量仍在',
  Boolean(usageAfter) && usageAfter === usageBefore,
  `${String(usageBefore).slice(0, 40)} → ${String(usageAfter).slice(0, 40)}`,
);
await shot('22-usage-ledger');

// 10. 诊断日志：导出与可选上报
const HOOK_PORT = MOCK_PORT + 7;
let webhookPayload = null;
const hookServer = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
  });
  req.on('end', () => {
    webhookPayload = body;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"ok":true}');
  });
});
await new Promise((resolve) => hookServer.listen(HOOK_PORT, '127.0.0.1', resolve));

await evaluate(
  `localStorage.setItem('industrial-saccharin/diagnostics/v1', JSON.stringify([{ id: 'diag_e2e', at: Date.now(), message: 'e2e 模拟的渲染错误', source: 'boundary' }]))`,
);
await send('Page.navigate', { url: `http://127.0.0.1:${APP_PORT}/` });
await sleep(3500);
await openSettings('数据');
await clickText('诊断日志');
await sleep(500);
await fillById('webhook-input', `http://127.0.0.1:${HOOK_PORT}/hook`);
await clickText('保存地址');
await sleep(400);
await clickText('上报');
await sleep(1500);

const diagText = await evaluate('document.body.innerText');
let reportedCount = 0;
try {
  reportedCount = JSON.parse(webhookPayload ?? '{}').entries?.length ?? 0;
} catch {
  reportedCount = -1;
}
check('诊断日志可上报到 webhook', reportedCount === 1, `收到 ${reportedCount} 条`);
check('界面反馈上报成功', diagText.includes('已上报'), diagText.slice(-60).replace(/\n/g, ' '));

await clickText('确定');
await sleep(300);
hookServer.close();

// 10.5 费用估算：自定义单价后应出现金额
await backToSettings();
await openSettings('用量');
await clickText('自定义单价');
await sleep(500);
await fillById('price-input-mock-chat', '1000');
await fillById('price-output-mock-chat', '1000');
await clickText('保存');
await sleep(700);
const costText = await evaluate('document.body.innerText');
const costValues = [...costText.matchAll(/≈ \$([\d.]+)/g)].map((match) => Number(match[1]));
check(
  '自定义单价后显示估算花费',
  costValues.some((value) => value > 0),
  costValues.join(' / '),
);
await shot('26-pricing');

// 10.6 用量导出 CSV
const csvBefore = readdirSync(DOWNLOAD_DIR).filter((file) => file.endsWith('.csv')).length;
await clickText('导出 CSV');
await sleep(1200);
const csvFiles = readdirSync(DOWNLOAD_DIR).filter((file) => file.endsWith('.csv'));
const latestCsv = csvFiles.sort().at(-1);
const csvContent = latestCsv ? readFileSync(path.join(DOWNLOAD_DIR, latestCsv), 'utf8') : '';
check(
  '用量可导出 CSV',
  csvFiles.length > csvBefore && csvContent.includes('模型') && csvContent.includes('mock-chat'),
  latestCsv ?? '没有生成文件',
);
await shot('29-csv-export');

// 10.7 加密备份：导出 → 粘贴导入 → 解密
const encryptedBefore = readdirSync(DOWNLOAD_DIR).filter((file) => file.includes('-encrypted-')).length;
await backToSettings();
await openSettings('数据');
await clickText('加密导出');
await sleep(500);
await fillById('export-pass', 'saccharin-123');
await fillById('export-pass2', 'saccharin-123');
const encryptBtn = await evaluate(`(() => {
  const el = document.querySelector('[data-testid="confirm-encrypt-export"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
await clickAt(encryptBtn);
// 加密是异步分片执行的：先确认进度条出现（避免用户以为卡死），再等文件落地
let sawEncryptProgress = false;
for (let index = 0; index < 25; index += 1) {
  if (await evaluate(`Boolean(document.querySelector('[data-testid="crypto-progress"]'))`)) {
    sawEncryptProgress = true;
    break;
  }
  await sleep(100);
}
for (let index = 0; index < 60; index += 1) {
  if (readdirSync(DOWNLOAD_DIR).filter((file) => file.includes('-encrypted-')).length > encryptedBefore)
    break;
  await sleep(200);
}
check('加密导出时显示进度条', sawEncryptProgress);
const encryptedFiles = readdirSync(DOWNLOAD_DIR).filter((file) => file.includes('-encrypted-'));
const latestEncrypted = encryptedFiles.sort().at(-1);
const encryptedRaw = latestEncrypted ? readFileSync(path.join(DOWNLOAD_DIR, latestEncrypted), 'utf8') : '';
check(
  '加密导出生成密文备份',
  encryptedFiles.length > encryptedBefore && encryptedRaw.includes('industrial-saccharin/encrypted'),
  latestEncrypted ?? '没有生成文件',
);
await clickText('确定');
await sleep(300);

await clickText('粘贴导入');
await sleep(400);
await fillById('backup-json-input', encryptedRaw);
await clickText('导入');
await sleep(800);
const passPrompt = await evaluate('document.body.innerText');
check(
  '识别到加密备份并要求口令',
  passPrompt.includes('这份备份已加密'),
  passPrompt.slice(-60).replace(/\n/g, ' '),
);
await fillById('import-pass', 'saccharin-123');
const decryptBtn = await evaluate(`(() => {
  const el = document.querySelector('[data-testid="confirm-decrypt-import"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
await clickAt(decryptBtn);
let sawDecryptProgress = false;
for (let index = 0; index < 25; index += 1) {
  if (await evaluate(`Boolean(document.querySelector('[data-testid="crypto-progress-decrypt"]'))`)) {
    sawDecryptProgress = true;
    break;
  }
  await sleep(100);
}
check('解密导入时显示进度条', sawDecryptProgress);
for (let index = 0; index < 60; index += 1) {
  const text = await evaluate('document.body.innerText');
  if (text.includes('导入了')) break;
  await sleep(200);
}
const decryptedText = await evaluate('document.body.innerText');
check('解密后正常合并', decryptedText.includes('导入了'), decryptedText.slice(-60).replace(/\n/g, ' '));
await shot('30-encrypted-backup');
await clickText('确定');
await sleep(300);

// 11. 宽屏双栏布局
await send('Emulation.setDeviceMetricsOverride', {
  width: 1280,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});
await sleep(600);
await gotoTab('智能体');
await clickText('开始对话');
await sleep(900);
const wideState = await evaluate(`(() => {
  const rail = document.querySelector('[data-testid="conversation-rail"]');
  const header = document.querySelector('[data-testid="chat-header"]');
  return {
    railWidth: rail ? Math.round(rail.getBoundingClientRect().width) : null,
    hasHeader: Boolean(header),
  };
})()`);
check('宽屏显示左侧会话栏', Number(wideState.railWidth) >= 300, String(wideState.railWidth));
check('宽屏右侧聊天区仍在', wideState.hasHeader);
await shot('23-wide-split');
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});

// 8.7 人设调试器：最终提示词 + 试跑
await send('Page.navigate', { url: `http://127.0.0.1:${APP_PORT}/` });
await sleep(1600);
await clickText('智能体');
await sleep(600);
await clickAt(await evaluate(byAria('编辑')));
await sleep(600);
await clickAt(await evaluate(byTestId('open-persona-debugger')));
await sleep(700);
const promptText = await evaluate('document.body.innerText');
check(
  '调试器展示最终提示词',
  promptText.includes('最终 system prompt') && promptText.includes('# 篇幅'),
  promptText.slice(0, 60).replace(/\n/g, ' '),
);
await fillById('debugger-test-input', '在吗');
await clickAt(await evaluate(byTestId('debugger-run')));
await sleep(1600);
const runText = await evaluate('document.body.innerText');
check('调试器试跑拿到回复', runText.includes('pong'), runText.slice(-60).replace(/\n/g, ' '));
await shot('31-persona-debugger');
await clickAt(await evaluate(byAria('返回')));
await sleep(500);
await clickAt(await evaluate(byAria('返回')));
await sleep(500);

// 9. 国际化：切到英文再切回
await send('Page.navigate', { url: `http://127.0.0.1:${APP_PORT}/` });
await sleep(1600);
await openSettings('外观');
await clickText('English');
await sleep(700);
const enText = await evaluate('document.body.innerText');
check(
  '切换英文后界面文案变化',
  enText.includes('Appearance') && /language/i.test(enText),
  enText.slice(0, 60).replace(/\n/g, ' '),
);
await clickText('中文');
await sleep(500);
await shot('32-i18n');

// 13. 功能开关：关掉 Markdown 后，同一条回复按纯文本显示
// 假模型只在 OpenAI 兼容接口下返回 Markdown，先把默认接口切回本地假模型
await gotoTab('设置');
await clickText('模型接口');
await sleep(700);
await clickText('设为默认');
await sleep(600);
await gotoTab('智能体');
await clickText('开始对话');
await sleep(900);
await fillById('composer-input', '来点 markdown 看看');
await clickAt(await evaluate(byAria('发送')));
await sleep(2400);
const markedUp = await evaluate('document.body.innerText');
check(
  'Markdown 开启时渲染成富文本',
  !markedUp.includes('**加粗**') && markedUp.includes('加粗'),
  markedUp.slice(-60).replace(/\n/g, ' '),
);

// 开关在 Web 上由 RN-Web 的 Pressable 处理，直接派发 click 比坐标点更稳
const toggleMarkdown = async () =>
  evaluate(`(() => {
    const el = document.querySelector('[aria-label="Markdown 渲染"]');
    if (!el) return 'missing';
    el.click();
    return el.getAttribute('aria-checked');
  })()`);
const readMarkdownSwitch = () =>
  evaluate(`document.querySelector('[aria-label="Markdown 渲染"]')?.getAttribute('aria-checked')`);

await gotoTab('设置');
await clickText('功能');
await sleep(700);
await toggleMarkdown();
await sleep(500);
const switchedOff = await readMarkdownSwitch();
check('功能开关可关掉 Markdown', switchedOff === 'false', String(switchedOff));

await gotoTab('聊天');
await clickText('来点 markdown 看看');
await sleep(900);
const plainText = await evaluate('document.body.innerText');
check(
  '关掉 Markdown 后回复按纯文本显示',
  plainText.includes('**加粗**'),
  plainText.slice(-60).replace(/\n/g, ' '),
);
await shot('33-feature-flag-off');

// 收尾：把开关恢复默认，避免影响下一次跑
await gotoTab('设置');
await clickText('功能');
await sleep(700);
await toggleMarkdown();
await sleep(500);
const restored = await readMarkdownSwitch();
check('功能开关可恢复', restored === 'true', String(restored));

// 14. 提示词设置：全局后缀必须真的进到发给模型的 system prompt 里
await gotoTab('设置');
await clickText('提示词');
await sleep(800);
await fillById('prompt-suffix', '【E2E】这条是全局后缀');
await sleep(400);
await gotoTab('智能体');
await clickText('开始对话');
await sleep(900);
await fillById('composer-input', '随便说一句');
await clickAt(await evaluate(byAria('发送')));
await sleep(2400);
const systemPrompt = (lastStreamBody?.messages ?? [])
  .filter((item) => item.role === 'system')
  .map((item) => String(item.content ?? ''))
  .join('\n');
check(
  '设置里的全局后缀进入了 system prompt',
  systemPrompt.includes('【E2E】这条是全局后缀'),
  systemPrompt.slice(0, 80).replace(/\n/g, ' '),
);

// 关掉「边界」段落后，同一段文案不该再出现
await gotoTab('设置');
await clickText('提示词');
await sleep(800);
await evaluate(`(() => {
  const el = document.querySelector('[aria-label="边界"]');
  if (!el) return null;
  el.click();
  return true;
})()`);
await sleep(400);
await gotoTab('智能体');
await clickText('开始对话');
await sleep(900);
await fillById('composer-input', '再说一句');
await clickAt(await evaluate(byAria('发送')));
await sleep(2400);
const trimmedSystem = (lastStreamBody?.messages ?? [])
  .filter((item) => item.role === 'system')
  .map((item) => String(item.content ?? ''))
  .join('\n');
check(
  '关掉段落后 system prompt 里不再有该段',
  !trimmedSystem.includes('# 边界') && trimmedSystem.includes('【E2E】这条是全局后缀'),
  trimmedSystem.slice(-60).replace(/\n/g, ' '),
);

// 收尾：恢复提示词默认，避免影响下一次跑
await gotoTab('设置');
await clickText('提示词');
await sleep(800);
await clickText('全部恢复默认');
await sleep(500);

const failed = results.filter((r) => !r.ok);
console.log(`\n结果：${results.length - failed.length}/${results.length} 项通过`);
edge.kill();
server.close();
mock.close();
process.exit(failed.length ? 1 : 0);
