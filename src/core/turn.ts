import type { DriveMode } from './types';

/**
 * 会话级「回合状态机」。
 * 三种模式的差异，本质上就是「用户发完消息之后，谁在等谁」：
 * - manual   等你以对方口吻回一条（不调 API）
 * - assisted 等你给方向（然后才调 API）
 * - auto     直接等 API
 */
export type TurnPhase =
  | { kind: 'idle' }
  | { kind: 'awaiting-manual'; userMessageId: string }
  | { kind: 'awaiting-direction'; userMessageId: string; direction: string; temperature: number }
  | {
      kind: 'writing';
      mode: DriveMode;
      userMessageId?: string;
      assistantMessageId?: string;
      direction?: string;
      temperature?: number;
    };

export type TurnEvent =
  | { type: 'send'; mode: DriveMode; userMessageId: string; temperature: number }
  | { type: 'set-direction'; direction: string; temperature: number }
  | { type: 'launch'; assistantMessageId: string }
  | { type: 'manual-submit' }
  | { type: 'complete' }
  | { type: 'cancel' };

export const IDLE: TurnPhase = { kind: 'idle' };

export function turnReducer(phase: TurnPhase, event: TurnEvent): TurnPhase {
  switch (event.type) {
    case 'send': {
      if (event.mode === 'manual') {
        return { kind: 'awaiting-manual', userMessageId: event.userMessageId };
      }
      if (event.mode === 'assisted') {
        return {
          kind: 'awaiting-direction',
          userMessageId: event.userMessageId,
          direction: '',
          temperature: event.temperature,
        };
      }
      return { kind: 'writing', mode: 'auto', userMessageId: event.userMessageId };
    }

    case 'set-direction': {
      if (phase.kind !== 'awaiting-direction') return phase;
      return { ...phase, direction: event.direction, temperature: event.temperature };
    }

    case 'launch': {
      if (phase.kind !== 'awaiting-direction' && phase.kind !== 'idle') return phase;
      return {
        kind: 'writing',
        mode: 'assisted',
        userMessageId: phase.kind === 'awaiting-direction' ? phase.userMessageId : undefined,
        assistantMessageId: event.assistantMessageId,
        direction: phase.kind === 'awaiting-direction' ? phase.direction : undefined,
        temperature: phase.kind === 'awaiting-direction' ? phase.temperature : undefined,
      };
    }

    case 'manual-submit': {
      if (phase.kind !== 'awaiting-manual') return phase;
      return IDLE;
    }

    case 'complete': {
      if (phase.kind !== 'writing') return phase;
      return IDLE;
    }

    case 'cancel':
      return IDLE;

    default:
      return phase;
  }
}

/** 输入框是否可写：只有完全空闲时，才允许用户发下一条。 */
export function canCompose(phase: TurnPhase): boolean {
  return phase.kind === 'idle';
}

/** 是否正在等模型输出（用于显示停止按钮）。 */
export function isWriting(phase: TurnPhase): boolean {
  return phase.kind === 'writing';
}

/** 是否处于「等你自己出演」的状态。 */
export function isAwaitingUser(phase: TurnPhase): boolean {
  return phase.kind === 'awaiting-manual' || phase.kind === 'awaiting-direction';
}

/** 界面底部提示语。 */
export function phaseHint(phase: TurnPhase): string | null {
  switch (phase.kind) {
    case 'awaiting-manual':
      return '轮到你以角色口吻撰写回复，不消耗 token。';
    case 'awaiting-direction':
      return '可指定本轮方向；不填写则由模型自行发挥。';
    case 'writing':
      return '正在输入…';
    default:
      return null;
  }
}
