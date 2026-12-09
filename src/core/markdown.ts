/**
 * 极简 Markdown 解析：只覆盖聊天里真正会出现的语法。
 * 纯函数、无依赖，输出可直接渲染的块与行内片段，便于单测。
 *
 * 支持：段落、**粗体**、*斜体* / _斜体_、`行内代码`、[链接](url)、裸链接、
 * ``` 代码块、- / 1. 列表、> 引用、# 标题。
 */

export type InlineSpan =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; text: string; href: string };

export type MarkdownBlock =
  | { type: 'paragraph'; spans: InlineSpan[] }
  | { type: 'heading'; level: number; spans: InlineSpan[] }
  | { type: 'code'; language?: string; code: string }
  | { type: 'list'; ordered: boolean; items: InlineSpan[][] }
  | { type: 'quote'; spans: InlineSpan[] };

const INLINE_PATTERN =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(_[^_\n]+_)|(\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))|(https?:\/\/[^\s<>()]+)/g;

const SAFE_HREF = /^(https?:\/\/|mailto:)/i;

export function parseInline(text: string): InlineSpan[] {
  const spans: InlineSpan[] = [];
  let cursor = 0;

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) spans.push({ type: 'text', text: text.slice(cursor, index) });

    const token = match[0];
    if (token.startsWith('`')) {
      spans.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('**')) {
      spans.push({ type: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('[')) {
      const close = token.indexOf('](');
      const label = token.slice(1, close);
      const href = token.slice(close + 2, -1);
      if (SAFE_HREF.test(href)) {
        spans.push({ type: 'link', text: label || href, href });
      } else {
        spans.push({ type: 'text', text: token });
      }
    } else if (token.startsWith('http')) {
      spans.push({ type: 'link', text: token, href: token });
    } else {
      spans.push({ type: 'italic', text: token.slice(1, -1) });
    }

    cursor = index + token.length;
  }

  if (cursor < text.length) spans.push({ type: 'text', text: text.slice(cursor) });
  return spans.filter((span) => span.text.length > 0);
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = line.match(/^```(\S*)\s*$/);
    if (fence) {
      const language = fence[1] || undefined;
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !/^```\s*$/.test(lines[index] ?? '')) {
        codeLines.push(lines[index] ?? '');
        index += 1;
      }
      index += 1; // 跳过结束围栏（未闭合时越界也没关系）
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading[1]?.length ?? 1,
        spans: parseInline(heading[2] ?? ''),
      });
      index += 1;
      continue;
    }

    const listItem = line.match(/^\s*([-*+]|\d+\.)\s+(.*)$/);
    if (listItem) {
      const ordered = /\d/.test(listItem[1] ?? '');
      const items: InlineSpan[][] = [];
      while (index < lines.length) {
        const item = (lines[index] ?? '').match(/^\s*([-*+]|\d+\.)\s+(.*)$/);
        if (!item || /\d/.test(item[1] ?? '') !== ordered) break;
        items.push(parseInline(item[2] ?? ''));
        index += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index] ?? '')) {
        quoteLines.push((lines[index] ?? '').replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push({ type: 'quote', spans: parseInline(quoteLines.join('\n')) });
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length) {
      const current = lines[index] ?? '';
      if (!current.trim()) break;
      if (/^```/.test(current) || /^#{1,6}\s/.test(current) || /^>\s?/.test(current)) break;
      if (/^\s*([-*+]|\d+\.)\s+/.test(current)) break;
      paragraphLines.push(current);
      index += 1;
    }
    blocks.push({ type: 'paragraph', spans: parseInline(paragraphLines.join('\n')) });
  }

  return blocks;
}
