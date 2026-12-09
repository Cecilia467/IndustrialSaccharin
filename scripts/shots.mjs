import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 视觉验收脚本：静态托管 dist → 用 Edge 无头 + CDP 逐屏点击截图。
 * 不依赖 playwright，只用 Node 内置 WebSocket。
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const outDir = path.join(root, 'screenshots');
const PORT = 4789;
const DEBUG_PORT = 9333;

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function startServer() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
    let filePath = path.join(dist, url === '/' ? 'index.html' : url);
    if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
      filePath = path.join(dist, 'index.html'); // SPA 回退
    }
    res.setHeader('Content-Type', MIME[path.extname(filePath)] ?? 'application/octet-stream');
    createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function launchEdge(userDataDir) {
  const exe = EDGE_CANDIDATES.find((candidate) => existsSync(candidate));
  if (!exe) throw new Error('没有找到 Edge');
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-crash-reporter',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=2',
    '--window-size=420,900',
    'about:blank',
  ];
  return spawn(exe, args, { stdio: 'ignore', detached: false });
}

async function waitForDebugger() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (response.ok) return;
    } catch {
      // 还没起来
    }
    await sleep(250);
  }
  throw new Error('Edge 调试端口未就绪');
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      }
    });
  }

  send(method, params = {}) {
    this.id += 1;
    const id = this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP 超时: ${method}`));
        }
      }, 30000);
    });
  }
}

async function connect() {
  const targets = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json());
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('没有页面 target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  return new Cdp(ws);
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const profile = path.join(root, '.edge-profile');
  rmSync(profile, { recursive: true, force: true });

  const server = await startServer();
  const edge = launchEdge(profile);
  await waitForDebugger();
  const cdp = await connect();

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });

  const consoleErrors = [];
  cdp.ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      consoleErrors.push(message.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
    if (message.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(message.params.exceptionDetails?.exception?.description ?? 'exception');
    }
  });

  const evaluate = async (expression) => {
    const result = await cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };

  const shot = async (name) => {
    await sleep(350);
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    });
    writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data, 'base64'));
    const text = await evaluate('document.body.innerText');
    writeFileSync(path.join(outDir, `${name}.txt`), String(text ?? ''), 'utf8');

    // 交互元素跑出视口 = 真 bug（滚动内容除外）
    const unreachable = await evaluate(`(() => {
      const vh = window.innerHeight, vw = window.innerWidth;
      return [...document.querySelectorAll('[aria-label],button,[role="button"]')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          return r.bottom > vh + 4 || r.top < -4 || r.right > vw + 4 || r.left < -4;
        })
        .slice(0, 6)
        .map((el) => (el.getAttribute('aria-label') || el.innerText || '?').slice(0, 20));
    })()`);
    if (unreachable.length) console.log(`  ⚠ 视口外的交互元素: ${JSON.stringify(unreachable)}`);

    console.log(`  ✓ ${name}.png`);
  };

  const clickAt = async (x, y) => {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await cdp.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        clickCount: 1,
        buttons: type === 'mousePressed' ? 1 : 0,
      });
      await sleep(40);
    }
  };

  const findByText = async (text, exact = true) =>
    evaluate(`(() => {
      const nodes = [...document.querySelectorAll('div,span,button,p')];
      const matches = nodes.filter((el) => {
        const t = (el.innerText || '').trim();
        return ${exact ? `t === ${JSON.stringify(text)}` : `t.includes(${JSON.stringify(text)})`};
      });
      const el = matches[matches.length - 1];
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);

  const clickText = async (text, exact = true) => {
    const point = await findByText(text, exact);
    if (!point) throw new Error(`找不到文本：${text}`);
    await clickAt(point.x, point.y);
    await sleep(300);
  };

  const clickAria = async (label) => {
    const point = await evaluate(`(() => {
      const el = document.querySelector('[aria-label=${JSON.stringify(label)}]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!point) throw new Error(`找不到 aria-label：${label}`);
    await clickAt(point.x, point.y);
    await sleep(300);
  };

  /**
   * 点最后一个可见的同名元素。
   * 模态编辑器叠在 Tab 之上时，DOM 里会有两个 `aria-label="返回"`
   * （下面那个属于被盖住的页面），只点第一个等于没点。
   */
  const clickAriaLast = async (label) => {
    const point = await evaluate(`(() => {
      const nodes = [...document.querySelectorAll('[aria-label=${JSON.stringify(label)}]')]
        .filter((el) => el.offsetParent !== null);
      const el = nodes[nodes.length - 1];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!point) throw new Error(`找不到可见的 aria-label：${label}`);
    await clickAt(point.x, point.y);
    await sleep(300);
  };

  const typeInto = async (placeholderPart, text) => {
    const point = await evaluate(`(() => {
      const areas = [...document.querySelectorAll('textarea,input')];
      const el = areas.find((a) => (a.placeholder || '').includes(${JSON.stringify(placeholderPart)})) || areas[areas.length - 1];
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      el.focus();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!point) throw new Error(`找不到输入框：${placeholderPart}`);
    await clickAt(point.x, point.y);
    await cdp.send('Input.insertText', { text });
    await sleep(200);
  };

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
    await cdp.send('Input.insertText', { text });
    await sleep(180);
  };

  const step = async (label, fn) => {
    try {
      await fn();
      console.log(`✓ ${label}`);
    } catch (error) {
      console.log(`✗ ${label} → ${error.message}`);
      try {
        const info = await evaluate(`(() => ({
          text: document.body.innerText.slice(0, 1200),
          aria: [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')),
          inputs: [...document.querySelectorAll('input,textarea')].map((e) => e.placeholder),
        }))()`);
        console.log('  DOM:', JSON.stringify(info));
      } catch {
        console.log('  DOM 读取失败');
      }
    }
  };

  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await sleep(4000);

  await step('会话列表（空）', async () => {
    await shot('01-chats');
  });

  await step('新建智能体', async () => {
    await clickText('创建智能体');
    await sleep(900);
    await shot('02-agent-editor');
  });

  await step('填写智能体', async () => {
    await fillById('agent-name', '糖精');
    await fillById('agent-tagline', '甜得发苦的深夜网友');
    await fillById('agent-persona', '你在便利店上夜班，说话懒散，用短句，嘴硬心软。');
    await shot('03-agent-editor-filled');
    await clickText('保存');
    await sleep(1000);
    await clickText('智能体');
    await sleep(700);
    await shot('04-agents');
  });

  await step('进入聊天', async () => {
    await clickText('开始对话');
    await sleep(1200);
    await shot('05-chat-empty');
  });

  await step('切换辅助模式', async () => {
    await clickText('辅助');
    await fillById('composer-input', '今天加班到十一点，地铁上全是人。');
    await clickAria('发送');
    await sleep(700);
    await shot('06-director-panel');
  });

  await step('填写导演指令', async () => {
    await fillById('director-input', '先冷嘲一句，再假装随口问一句吃饭没');
    await shot('07-director-filled');
    await clickText('按这个方向生成');
    await sleep(1500);
    await shot('08-error-state');
  });

  await step('切换手动模式', async () => {
    await clickText('手动');
    await fillById('composer-input', '那你早点睡，别又熬到三点。');
    await clickAria('发送');
    await sleep(600);
    await shot('09-manual-panel');
    await fillById('manual-input', '睡不着，你陪我说会儿话。');
    await shot('10-manual-typing');
  });

  await step('设置页', async () => {
    await clickAria('返回');
    await sleep(700);
    await clickText('设置');
    await sleep(700);
    await shot('11-settings');
    await clickText('模型接口');
    await sleep(600);
    await shot('11b-settings-providers');
  });

  await step('功能开关', async () => {
    await clickAria('返回');
    await sleep(600);
    await clickText('功能');
    await sleep(700);
    await shot('11c-settings-features');
    await clickAria('返回');
    await sleep(600);
  });

  await step('提示词设置', async () => {
    await clickText('提示词');
    await sleep(700);
    await shot('11d-settings-prompt');
    await clickAria('返回');
    await sleep(600);
  });

  await step('接口编辑', async () => {
    await clickText('模型接口');
    await sleep(600);
    await clickText('添加接口');
    await sleep(900);
    await shot('12-provider-editor');
    await clickAriaLast('返回');
    await sleep(800);
    await clickAriaLast('返回');
    await sleep(800);
  });

  // 外观设置（应用固定深色）
  await step('外观设置', async () => {
    // 上一步可能已经停在设置首页，也可能还差一层返回
    const atSettingsIndex = await evaluate(
      "document.body.innerText.includes('外观') && document.body.innerText.includes('模型接口')",
    );
    if (!atSettingsIndex) {
      await clickAriaLast('返回');
      await sleep(700);
    }
    await clickText('外观');
    await sleep(700);
    await clickAriaLast('返回');
    await sleep(600);
    await clickText('聊天');
    await sleep(600);
    await shot('13-dark-chats');
  });

  const errors = consoleErrors.filter((line) => line && !line.includes('favicon'));
  console.log(`\n控制台错误 ${errors.length} 条`);
  errors.slice(0, 8).forEach((line) => console.log('  !', line.slice(0, 300)));

  edge.kill();
  server.close();
  process.exit(0);
}

main().catch((error) => {
  console.error('截图失败：', error);
  process.exit(1);
});
