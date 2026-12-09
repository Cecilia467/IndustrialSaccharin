import type { DriveMode, Gender } from './types';

export interface DriveModeMeta {
  value: DriveMode;
  label: string;
  short: string;
  tagline: string;
  description: string;
  /** 该模式下的「下一句话由谁写」 */
  author: string;
}

export const DRIVE_MODES: DriveModeMeta[] = [
  {
    value: 'manual',
    label: '手动',
    short: '手动',
    tagline: '由你撰写，不调用模型',
    description: '以角色口吻撰写回复。不消耗 token，语气完全可控。',
    author: '你',
  },
  {
    value: 'assisted',
    label: '辅助',
    short: '辅助',
    tagline: '你指定方向，模型生成回复',
    description: '指定本轮方向与温度，方向将作为导演指令注入提示词。',
    author: '你 + AI',
  },
  {
    value: 'auto',
    label: '自动',
    short: '自动',
    tagline: '由模型自动生成回复',
    description: '回复内容与温度均由模型决定。',
    author: 'AI',
  },
];

export function driveModeMeta(mode: DriveMode): DriveModeMeta {
  return DRIVE_MODES.find((m) => m.value === mode) ?? DRIVE_MODES[2]!;
}

export const GENDERS: Array<{ value: Gender; label: string; pronoun: string }> = [
  { value: 'female', label: '女', pronoun: '她' },
  { value: 'male', label: '男', pronoun: '他' },
  { value: 'nonbinary', label: '非二元', pronoun: 'TA' },
  { value: 'unspecified', label: '保密', pronoun: 'TA' },
];

export function genderMeta(gender: Gender) {
  return GENDERS.find((g) => g.value === gender) ?? GENDERS[3]!;
}
