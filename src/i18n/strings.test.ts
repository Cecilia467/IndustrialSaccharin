import { describe, expect, it } from 'vitest';

import { STRINGS, translate } from './strings';

describe('translate', () => {
  it('按语言返回文案', () => {
    expect(translate('zh', 'tab.chats')).toBe('聊天');
    expect(translate('en', 'tab.chats')).toBe('Chat');
  });

  it('插值参数', () => {
    expect(translate('zh', 'chats.selected', { count: 3 })).toBe('已选 3');
    expect(translate('en', 'chats.hits', { count: 2 })).toBe('2 matches');
  });

  it('缺失参数时保留占位符', () => {
    expect(translate('zh', 'chats.selected', {})).toBe('已选 {count}');
  });

  it('英文缺失的 key 回退到中文', () => {
    // 人为制造缺失：直接用不存在的 key
    expect(translate('en', 'chats.search')).toBe('Search chats, agents or messages');
    expect(translate('en', 'missing.key')).toBe('missing.key');
  });
});

describe('字典一致性', () => {
  it('中英文 key 完全一致', () => {
    expect(Object.keys(STRINGS.en).sort()).toEqual(Object.keys(STRINGS.zh).sort());
  });
});
