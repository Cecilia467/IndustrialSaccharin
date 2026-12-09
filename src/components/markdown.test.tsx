import { describe, expect, it } from 'vitest';

import { renderMarkup, renderText } from '@/test/render';
import { MarkdownMessage } from './markdown';

describe('MarkdownMessage（模型回复的富文本）', () => {
  it('渲染段落、粗体、斜体、行内代码（标记不残留）', () => {
    const text = renderText(<MarkdownMessage content={'普通**加粗**和*斜体*，还有 `code`。'} />, 'zh');
    expect(text).toContain('加粗');
    expect(text).toContain('斜体');
    expect(text).toContain('code');
    // 解析后原始标记不该留在界面上
    expect(text).not.toContain('**加粗**');
    expect(text).not.toContain('`code`');
  });

  it('标题解析掉 # 前缀', () => {
    const text = renderText(<MarkdownMessage content={'# 一级标题\n\n### 三级标题'} />, 'zh');
    expect(text).toContain('一级标题');
    expect(text).toContain('三级标题');
    expect(text).not.toContain('# 一级标题');
  });

  it('代码块显示语言标签与复制按钮', () => {
    const html = renderMarkup(<MarkdownMessage content={'```ts\nconst a = 1;\n```'} />, 'zh');
    expect(html).toContain('ts');
    expect(html).toContain('const a = 1;');
    expect(html).toContain('复制');
    expect(html).toContain('aria-label="复制代码"');
  });

  it('代码块没写语言时回退到「代码」/「code」', () => {
    expect(renderText(<MarkdownMessage content={'```\nx\n```'} />, 'zh')).toContain('代码');
    expect(renderText(<MarkdownMessage content={'```\nx\n```'} />, 'en')).toContain('code');
  });

  it('列表与引用', () => {
    const html = renderMarkup(<MarkdownMessage content={'- 第一项\n- 第二项\n\n> 一句引用'} />, 'zh');
    expect(html).toContain('第一项');
    expect(html).toContain('第二项');
    expect(html).toContain('一句引用');
  });

  it('超长内容降级为纯文本（不做解析）', () => {
    const long = '**不该加粗**' + 'x'.repeat(20_001);
    const html = renderMarkup(<MarkdownMessage content={long} />, 'zh');
    expect(html).toContain('**不该加粗**');
    expect(html).not.toContain('font-weight');
  });

  it('流式末尾显示光标', () => {
    const html = renderMarkup(<MarkdownMessage content={'写到一半'} showCursor />, 'zh');
    expect(html).toContain('▍');
  });
});
