import { describe, expect, it } from 'vitest';

import { renderMarkup, renderText } from '@/test/render';
import { Badge } from './badge';
import { Button } from './button';
import { Text } from './text';

/**
 * 布局稳定性契约：
 * - Button 加载时保留子节点占位（spinner 只是覆盖层），按钮宽度不塌陷；
 * - Badge 只渲染单行文本，状态徽章不得依赖多行内容撑高度。
 */
describe('布局稳定性', () => {
  it('Button 加载时保留原文字占位，spinner 作为覆盖层', () => {
    const element = (
      <Button loading>
        <Text>保存</Text>
      </Button>
    );
    const html = renderMarkup(element, 'zh');
    // 原文字仍在 DOM 中（opacity-0 占位），不会因为换成 spinner 而让按钮变窄
    expect(html).toContain('保存');
    expect(html).toContain('role="progressbar"');
    expect(renderText(element, 'zh')).toContain('保存');
  });

  it('Badge 只输出一行短文本', () => {
    const html = renderMarkup(<Badge>默认</Badge>, 'zh');
    expect(renderText(<Badge>默认</Badge>, 'zh')).toContain('默认');
    // 状态徽章内部没有换行节点
    expect(html).not.toContain('<br');
  });
});
