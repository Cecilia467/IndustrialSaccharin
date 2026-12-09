import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { PALETTE } from './palette';

/**
 * 设计规范守门测试：
 * global.css 是 NativeWind 的运行时主题，palette.ts 是 JS 侧（图标、状态栏）的事实来源。
 * 应用只有深色主题，两边一旦漂移，就会出现「图标颜色与文字颜色不一致」这类难查的问题，这里强制对齐。
 */
function readVariables(selector: ':root') {
  const css = readFileSync(path.resolve(__dirname, '../../global.css'), 'utf8');
  const start = css.indexOf(selector);
  expect(start, `global.css 缺少 ${selector}`).toBeGreaterThan(-1);
  const blockStart = css.indexOf('{', start);
  const blockEnd = css.indexOf('}', blockStart);
  const body = css.slice(blockStart + 1, blockEnd);

  const vars: Record<string, string> = {};
  for (const line of body.split('\n')) {
    const match = line.match(/--([a-z-]+):\s*([^;]+);/);
    if (match) vars[match[1]!] = match[2]!.trim();
  }
  return vars;
}

describe('主题变量一致性', () => {
  it('深色主题与 palette.dark 完全一致', () => {
    const vars = readVariables(':root');
    for (const [token, value] of Object.entries(PALETTE.dark)) {
      expect(vars[token], `token --${token} 不一致`).toBe(value);
    }
  });

  it('不再保留浅色主题定义', () => {
    const vars = readVariables(':root');
    // 背景与前景必须是深色值
    expect(vars.background).toBe(PALETTE.dark.background);
    expect(vars.foreground).toBe(PALETTE.dark.foreground);
  });
});
