/**
 * 组件测试的渲染辅助。
 *
 * 用 `react-dom/server` 做静态渲染：不需要 jsdom，也不碰原生层，
 * 断言的是「渲染出来的文字与可访问性属性」这类组件契约。
 * 语言通过 `LocaleProvider` 在渲染期覆盖，不依赖全局 store 的水合状态。
 */
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { LocaleProvider, type Locale } from '@/i18n';

/** 渲染成 HTML 字符串；locale 为空时跟随全局设置 */
export function renderMarkup(element: ReactElement, locale?: Locale): string {
  if (!locale) return renderToStaticMarkup(element);
  return renderToStaticMarkup(<LocaleProvider locale={locale}>{element}</LocaleProvider>);
}

/** 渲染并剥掉所有标签，只留文字，便于断言「界面上写了什么」 */
export function renderText(element: ReactElement, locale?: Locale): string {
  return renderMarkup(element, locale)
    .replace(/<[^>]+>/g, '|')
    .replace(/\|+/g, '|')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'");
}
