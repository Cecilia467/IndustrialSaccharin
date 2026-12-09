import { describe, expect, it } from 'vitest';

import { renderMarkup, renderText } from '@/test/render';
import { ModeBar } from './ModeBar';

describe('ModeBar（模式切换条）', () => {
  it('三个模式都在，且都是 tab', () => {
    const html = renderMarkup(
      <ModeBar mode="assisted" providerKind="openai" temperature={0.8} onModeChange={() => undefined} />,
      'zh',
    );

    expect(html).toContain('手动');
    expect(html).toContain('辅助');
    expect(html).toContain('自动');
    expect(html).not.toContain('驾驶');
    expect(html.match(/role="tab"/g)).toHaveLength(3);
  });

  it('温度上限跟着协议走：OpenAI 2.0 / Anthropic 1.0', () => {
    expect(
      renderText(
        <ModeBar mode="auto" providerKind="openai" temperature={0.8} onModeChange={() => undefined} />,
        'zh',
      ),
    ).toContain('0.80 / 2');

    expect(
      renderText(
        <ModeBar mode="auto" providerKind="anthropic" temperature={0.8} onModeChange={() => undefined} />,
        'zh',
      ),
    ).toContain('0.80 / 1');
  });

  it('英文界面下模式名切英文', () => {
    const text = renderText(<ModeBar mode="auto" temperature={0.8} onModeChange={() => undefined} />, 'en');
    expect(text).toContain('Manual');
    expect(text).toContain('Assisted');
    expect(text).toContain('Auto');
    expect(text).not.toContain('手动');
  });
});
