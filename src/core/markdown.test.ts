import { describe, expect, it } from 'vitest';

import { parseInline, parseMarkdown } from './markdown';

describe('parseInline', () => {
  it('解析粗体、斜体、行内代码', () => {
    expect(parseInline('这是**粗体**和*斜体*和`code`')).toEqual([
      { type: 'text', text: '这是' },
      { type: 'bold', text: '粗体' },
      { type: 'text', text: '和' },
      { type: 'italic', text: '斜体' },
      { type: 'text', text: '和' },
      { type: 'code', text: 'code' },
    ]);
  });

  it('解析 Markdown 链接与裸链接', () => {
    expect(parseInline('[文档](https://example.com/a) 与 https://example.com/b')).toEqual([
      { type: 'link', text: '文档', href: 'https://example.com/a' },
      { type: 'text', text: ' 与 ' },
      { type: 'link', text: 'https://example.com/b', href: 'https://example.com/b' },
    ]);
  });

  it('拒绝非 http(s) 链接，按原文输出', () => {
    expect(parseInline('[坏链接](javascript:alert(1))')).toEqual([
      { type: 'text', text: '[坏链接](javascript:alert(1))' },
    ]);
  });

  it('普通文本原样返回', () => {
    expect(parseInline('就这样')).toEqual([{ type: 'text', text: '就这样' }]);
  });
});

describe('parseMarkdown', () => {
  it('段落保留换行', () => {
    const blocks = parseMarkdown('第一行\n第二行');
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ type: 'paragraph' });
    const spans = blocks[0]?.type === 'paragraph' ? blocks[0].spans : [];
    expect(spans.map((span) => span.text).join('')).toBe('第一行\n第二行');
  });

  it('解析带语言的代码块', () => {
    const blocks = parseMarkdown('前言\n```ts\nconst a = 1;\nconst b = 2;\n```\n结尾');
    expect(blocks).toHaveLength(3);
    expect(blocks[0]?.type).toBe('paragraph');
    expect(blocks[1]).toEqual({ type: 'code', language: 'ts', code: 'const a = 1;\nconst b = 2;' });
    expect(blocks[2]?.type).toBe('paragraph');
  });

  it('未闭合的代码块吃到结尾', () => {
    const blocks = parseMarkdown('```js\nconsole.log(1)');
    expect(blocks).toEqual([{ type: 'code', language: 'js', code: 'console.log(1)' }]);
  });

  it('解析有序 / 无序列表', () => {
    const unordered = parseMarkdown('- 一\n- 二');
    expect(unordered[0]).toMatchObject({ type: 'list', ordered: false });
    expect(unordered[0]?.type === 'list' ? unordered[0].items : []).toHaveLength(2);

    const ordered = parseMarkdown('1. 甲\n2. 乙');
    expect(ordered[0]).toMatchObject({ type: 'list', ordered: true });
  });

  it('解析引用与标题', () => {
    const blocks = parseMarkdown('# 标题\n> 引用一行');
    expect(blocks[0]).toMatchObject({ type: 'heading', level: 1 });
    expect(blocks[1]).toMatchObject({ type: 'quote' });
  });

  it('混合内容不会把代码块吞进段落', () => {
    const blocks = parseMarkdown('看这个：\n```\nx\n```\n完');
    expect(blocks.map((block) => block.type)).toEqual(['paragraph', 'code', 'paragraph']);
  });
});
