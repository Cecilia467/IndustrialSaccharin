import { describe, expect, it, vi } from 'vitest';

import { CAPABILITY_KEYS } from '@/core/capabilities';
import { renderMarkup, renderText } from '@/test/render';
import { CapabilitiesSettingsScreen } from './CapabilitiesSettingsScreen';

vi.mock('@/app/navigation', () => ({}));

const navigation = { goBack: () => undefined } as never;

describe('CapabilitiesSettingsScreen（能力设置）', () => {
  it('三个能力各一个开关，默认只开流式', () => {
    const html = renderMarkup(
      <CapabilitiesSettingsScreen navigation={navigation} route={{} as never} />,
      'zh',
    );
    expect(html.match(/role="switch"/g)).toHaveLength(CAPABILITY_KEYS.length);
    // 流式默认开，思考 / 多模态默认关
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html.match(/aria-checked="false"/g)).toHaveLength(CAPABILITY_KEYS.length - 1);
  });

  it('只有开启思考时才出现思考强度', () => {
    const text = renderText(<CapabilitiesSettingsScreen navigation={navigation} route={{} as never} />, 'zh');
    expect(text).toContain('流式输出');
    expect(text).toContain('思考');
    expect(text).toContain('多模态');
    // 默认关着思考，所以没有强度选择
    expect(text).not.toContain('思考强度');
  });

  it('英文界面下整页切英文', () => {
    const text = renderText(<CapabilitiesSettingsScreen navigation={navigation} route={{} as never} />, 'en');
    expect(text).toContain('Streaming');
    expect(text).toContain('Multimodal');
    expect(text).not.toContain('流式输出');
  });
});
