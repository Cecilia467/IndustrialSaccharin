import { describe, expect, it, vi } from 'vitest';

import { renderText } from '@/test/render';
import { PrivacyScreen } from './PrivacyScreen';

// 只为拿类型，但 node 下不解析 react-navigation（会带进 Flow 源码）
vi.mock('@/app/navigation', () => ({}));

const navigation = { goBack: () => undefined } as never;

describe('PrivacyScreen（隐私与数据）', () => {
  it('中文：五个小节都在，且说明密钥边界', () => {
    const text = renderText(<PrivacyScreen navigation={navigation} route={{} as never} />, 'zh');

    expect(text).toContain('隐私与数据');
    expect(text).toContain('数据存储位置');
    expect(text).toContain('API Key');
    expect(text).toContain('请求的去向');
    expect(text).toContain('头像与图片');
    expect(text).toContain('没有账号，没有埋点');
    expect(text).toContain('不会出现在导出备份里');
  });

  it('英文：整页切英文', () => {
    const text = renderText(<PrivacyScreen navigation={navigation} route={{} as never} />, 'en');

    expect(text).toContain('Privacy & data');
    expect(text).toContain('Where data is stored');
    expect(text).toContain('Where requests go');
    expect(text).toContain('No account, no tracking');
    expect(text).not.toContain('数据存储位置');
  });
});
