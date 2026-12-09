import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PROMPT_CONFIG,
  DEFAULT_PROMPT_SECTIONS,
  PROMPT_SECTION_KEYS,
  isPromptConfigCustomized,
  normalizePromptConfig,
  parseVoiceRules,
} from './prompt-config';

describe('prompt config', () => {
  it('默认配置：没有任何注入、段落全开', () => {
    expect(DEFAULT_PROMPT_CONFIG.globalPrefix).toBe('');
    expect(DEFAULT_PROMPT_CONFIG.globalSuffix).toBe('');
    expect(DEFAULT_PROMPT_CONFIG.voiceRules).toBe('');
    for (const key of PROMPT_SECTION_KEYS) {
      expect(DEFAULT_PROMPT_SECTIONS[key]).toBe(true);
    }
  });

  it('空数据 / 缺项按默认补', () => {
    expect(normalizePromptConfig(undefined)).toEqual(DEFAULT_PROMPT_CONFIG);
    expect(normalizePromptConfig({})).toEqual(DEFAULT_PROMPT_CONFIG);
    expect(normalizePromptConfig({ sections: { markdown: false } })).toEqual(DEFAULT_PROMPT_CONFIG);
  });

  it('部分段落关闭会保留其它默认', () => {
    const config = normalizePromptConfig({ sections: { safety: false, format: false } });
    expect(config.sections.safety).toBe(false);
    expect(config.sections.format).toBe(false);
    expect(config.sections.persona).toBe(true);
  });

  it('非布尔值不覆盖默认，未知段落键丢弃', () => {
    const config = normalizePromptConfig({
      sections: { persona: 'no' as unknown as boolean, nope: false },
    });
    expect(config.sections.persona).toBe(true);
    expect(Object.keys(config.sections).sort()).toEqual([...PROMPT_SECTION_KEYS].sort());
  });

  it('超长的注入内容会被截断', () => {
    const config = normalizePromptConfig({ globalPrefix: 'x'.repeat(5000) });
    expect(config.globalPrefix).toHaveLength(4000);
  });

  it('非字符串的注入内容按空处理', () => {
    const config = normalizePromptConfig({
      globalPrefix: 123 as unknown as string,
      globalSuffix: null as unknown as string,
    });
    expect(config.globalPrefix).toBe('');
    expect(config.globalSuffix).toBe('');
  });

  it('说话方式一行一条，忽略空行与列表符号', () => {
    expect(parseVoiceRules('- 只回一句\n\n  * 不用括号  \n')).toEqual(['只回一句', '不用括号']);
    expect(parseVoiceRules('')).toEqual([]);
  });

  it('isPromptConfigCustomized 能识别改动', () => {
    expect(isPromptConfigCustomized(DEFAULT_PROMPT_CONFIG)).toBe(false);
    expect(isPromptConfigCustomized({ ...DEFAULT_PROMPT_CONFIG, globalPrefix: '世界观' })).toBe(true);
    expect(
      isPromptConfigCustomized({
        ...DEFAULT_PROMPT_CONFIG,
        sections: { ...DEFAULT_PROMPT_SECTIONS, safety: false },
      }),
    ).toBe(true);
    // 只填了空白不算改
    expect(isPromptConfigCustomized({ ...DEFAULT_PROMPT_CONFIG, globalSuffix: '   ' })).toBe(false);
  });
});
