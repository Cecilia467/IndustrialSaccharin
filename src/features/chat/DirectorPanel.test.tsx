import { describe, expect, it } from 'vitest';

import type { Agent } from '@/core/types';
import { renderText } from '@/test/render';
import { DirectorPanel } from './DirectorPanel';

const agent: Agent = {
  id: 'agent-1',
  name: '糖精',
  gender: 'female',
  tagline: '',
  persona: '人设',
  greeting: '',
  temperature: 0.8,
  defaultMode: 'assisted',
  createdAt: 0,
  updatedAt: 0,
};

function panel(direction = '', temperature = 0.7) {
  return (
    <DirectorPanel
      agent={agent}
      providerKind="openai"
      direction={direction}
      temperature={temperature}
      onChangeDirection={() => undefined}
      onChangeTemperature={() => undefined}
      onLaunch={() => undefined}
      onCancel={() => undefined}
    />
  );
}

describe('DirectorPanel（辅助模式面板）', () => {
  it('标题带上角色名', () => {
    const text = renderText(panel(), 'zh');
    expect(text).toContain('为「糖精」指定方向');
  });

  it('温度区间文案跟着协议上限走', () => {
    expect(renderText(panel(), 'zh')).toContain('2.0 · 发散');
    expect(
      renderText(
        <DirectorPanel
          agent={agent}
          providerKind="anthropic"
          direction=""
          temperature={0.7}
          onChangeDirection={() => undefined}
          onChangeTemperature={() => undefined}
          onLaunch={() => undefined}
          onCancel={() => undefined}
        />,
        'zh',
      ),
    ).toContain('1.0 · 发散');
  });

  it('底部按钮：暂不发送 / 按这个方向生成', () => {
    const text = renderText(panel(), 'zh');
    expect(text).toContain('暂不发送');
    expect(text).toContain('按这个方向生成');
  });

  it('英文：标题与按钮都切英文', () => {
    const text = renderText(panel(), 'en');
    expect(text).toContain('Set a direction for 糖精');
    expect(text).toContain('Generate with this direction');
    expect(text).not.toContain('按这个方向生成');
  });
});
