import { describe, expect, it, vi } from 'vitest';

import { PROMPT_SECTION_KEYS } from '@/core/prompt-config';
import { renderMarkup, renderText } from '@/test/render';
import { PromptSettingsScreen } from './PromptSettingsScreen';

vi.mock('@/app/navigation', () => ({}));

const navigation = { goBack: () => undefined } as never;

describe('PromptSettingsScreen（提示词设置）', () => {
  it('提供全局前缀 / 后缀与自定义说话方式', () => {
    const html = renderMarkup(<PromptSettingsScreen navigation={navigation} route={{} as never} />, 'zh');
    expect(html).toContain('data-testid="prompt-prefix"');
    expect(html).toContain('data-testid="prompt-suffix"');
    expect(html).toContain('data-testid="prompt-voice-rules"');
    expect(html).toContain('全局注入');
  });

  it('14 个段落开关都在，默认全开', () => {
    const html = renderMarkup(<PromptSettingsScreen navigation={navigation} route={{} as never} />, 'zh');
    expect(html.match(/role="switch"/g)).toHaveLength(PROMPT_SECTION_KEYS.length);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(PROMPT_SECTION_KEYS.length);
    expect(PROMPT_SECTION_KEYS).toHaveLength(14);
  });

  it('段落名与说明都渲染出来', () => {
    const text = renderText(<PromptSettingsScreen navigation={navigation} route={{} as never} />, 'zh');
    expect(text).toContain('身份卡');
    expect(text).toContain('说话方式');
    expect(text).toContain('导演指令');
    expect(text).toContain('格式约束');
  });

  it('只包含全局提示词设置，不再显示智能体预览', () => {
    const text = renderText(<PromptSettingsScreen navigation={navigation} route={{} as never} />, 'zh');
    expect(text).toContain('全局前缀');
    expect(text).toContain('全局后缀');
    expect(text).not.toContain('最终提示词预览');
    expect(text).not.toContain('创建角色后可预览');
  });

  it('英文界面下整页切英文且不显示角色预览', () => {
    const text = renderText(<PromptSettingsScreen navigation={navigation} route={{} as never} />, 'en');
    expect(text).toContain('Global injection');
    expect(text).toContain('Sections');
    expect(text).toContain('Custom voice rules');
    expect(text).not.toContain('全局前缀');
    expect(text).not.toContain('Final prompt preview');
  });
});
