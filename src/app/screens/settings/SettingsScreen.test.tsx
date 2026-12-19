import type { ComponentProps } from 'react';
import type { ScrollView } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { renderText } from '@/test/render';
import { SettingsScreen } from './SettingsScreen';

const captureScrollProps = vi.hoisted(() => vi.fn<(props: ComponentProps<typeof ScrollView>) => void>());

vi.mock('react-native', async () => {
  const actual = await vi.importActual<typeof import('react-native')>('react-native');
  return {
    ...actual,
    ScrollView: (props: ComponentProps<typeof ScrollView>) => {
      captureScrollProps(props);
      return <actual.ScrollView {...props} />;
    },
  };
});

vi.mock('@/app/navigation', () => ({}));
vi.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: () => undefined }),
}));

describe('SettingsScreen（设置首页）', () => {
  it('关闭边缘回弹以免触底后的首次点击被吞掉，同时保留正常滚动', () => {
    captureScrollProps.mockClear();
    renderText(<SettingsScreen />, 'zh');

    const props = captureScrollProps.mock.lastCall?.[0];
    expect(props).toMatchObject({ overScrollMode: 'never', bounces: false });
    expect(props?.scrollEnabled).not.toBe(false);
  });

  it('每行只保留选项名称，没有右侧当前值与下方描述', () => {
    const text = renderText(<SettingsScreen />, 'zh');

    // 九个分类行 + 隐私入口
    for (const row of [
      '模型接口',
      '功能',
      '提示词',
      '外观',
      '能力',
      '生成',
      '用量',
      '数据',
      '隐私与数据',
      '关于',
    ]) {
      expect(text).toContain(row);
    }
    // 右侧摘要与下方描述都不再渲染
    for (const removed of [
      '个接口',
      '默认配置',
      '中文 · 跟随系统',
      '上下文与网络',
      '版本与作者',
      'v202612',
    ]) {
      expect(text).not.toContain(removed);
    }
    // 表单控件不该出现在首页（这些都在子页里）
    expect(text).not.toContain('上下文条数');
    expect(text).not.toContain('导出备份');
  });

  it('英文界面下选项名称切英文', () => {
    const text = renderText(<SettingsScreen />, 'en');
    expect(text).toContain('Model providers');
    expect(text).toContain('Features');
    expect(text).toContain('Appearance');
    expect(text).toContain('Data');
    expect(text).not.toContain('模型接口');
  });
});
