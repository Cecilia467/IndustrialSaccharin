import { describe, expect, it, vi } from 'vitest';

import { FEATURE_KEYS } from '@/core/features';
import { renderMarkup, renderText } from '@/test/render';
import { FeaturesSettingsScreen } from './FeaturesSettingsScreen';

vi.mock('@/app/navigation', () => ({}));

const navigation = { goBack: () => undefined } as never;

describe('FeaturesSettingsScreen（功能开关页）', () => {
  it('按场景分组，功能各有一行', () => {
    const text = renderText(<FeaturesSettingsScreen navigation={navigation} route={{} as never} />, 'zh');

    expect(text).toContain('聊天与消息');
    expect(text).toContain('数据与统计');
    expect(text).toContain('角色');

    // 抽查每条分组的代表项
    expect(text).toContain('Markdown 渲染');
    expect(text).toContain('长会话分页');
    expect(text).toContain('加密备份');
    expect(text).toContain('人设调试器');
    expect(text).toContain('头像上传');
  });

  it('每个功能一个开关，默认全开', () => {
    const html = renderMarkup(<FeaturesSettingsScreen navigation={navigation} route={{} as never} />, 'zh');

    expect(html.match(/role="switch"/g)).toHaveLength(FEATURE_KEYS.length);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(FEATURE_KEYS.length);
  });

  it('页头不再显示数量副标题', () => {
    const text = renderText(<FeaturesSettingsScreen navigation={navigation} route={{} as never} />, 'zh');
    expect(text).not.toContain('已开启');
  });

  it('英文界面下功能名与描述都切英文', () => {
    const text = renderText(<FeaturesSettingsScreen navigation={navigation} route={{} as never} />, 'en');
    expect(text).toContain('Chat & messages');
    expect(text).toContain('Markdown rendering');
    expect(text).toContain('Encrypted backup');
    expect(text).not.toContain('长会话分页');
  });
});
