import { describe, expect, it } from 'vitest';

import { IDLE, canCompose, isAwaitingUser, isWriting, phaseHint, turnReducer, type TurnPhase } from './turn';

const send = (mode: 'manual' | 'assisted' | 'auto') => ({
  type: 'send' as const,
  mode,
  userMessageId: 'u1',
  temperature: 0.8,
});

describe('turnReducer · 手动模式', () => {
  it('发消息后进入 awaiting-manual，不触发 API', () => {
    const phase = turnReducer(IDLE, send('manual'));
    expect(phase).toEqual({ kind: 'awaiting-manual', userMessageId: 'u1' });
    expect(isWriting(phase)).toBe(false);
    expect(isAwaitingUser(phase)).toBe(true);
    expect(canCompose(phase)).toBe(false);
  });

  it('代笔发出后回到 idle', () => {
    const phase = turnReducer(turnReducer(IDLE, send('manual')), { type: 'manual-submit' });
    expect(phase).toEqual(IDLE);
    expect(canCompose(phase)).toBe(true);
  });

  it('空闲时 manual-submit 是无效事件', () => {
    expect(turnReducer(IDLE, { type: 'manual-submit' })).toEqual(IDLE);
  });
});

describe('turnReducer · 辅助模式', () => {
  it('发消息后先等方向', () => {
    const phase = turnReducer(IDLE, send('assisted'));
    expect(phase).toEqual({
      kind: 'awaiting-direction',
      userMessageId: 'u1',
      direction: '',
      temperature: 0.8,
    });
  });

  it('可以反复调整方向与温度', () => {
    let phase = turnReducer(IDLE, send('assisted'));
    phase = turnReducer(phase, { type: 'set-direction', direction: '更暧昧', temperature: 0.9 });
    phase = turnReducer(phase, { type: 'set-direction', direction: '更暧昧，别太快', temperature: 0.95 });
    expect(phase).toMatchObject({ direction: '更暧昧，别太快', temperature: 0.95 });
  });

  it('出发后进入 writing，并携带方向', () => {
    let phase = turnReducer(IDLE, send('assisted'));
    phase = turnReducer(phase, { type: 'set-direction', direction: '直接说破', temperature: 1 });
    phase = turnReducer(phase, { type: 'launch', assistantMessageId: 'a1' });
    expect(phase).toEqual({
      kind: 'writing',
      mode: 'assisted',
      userMessageId: 'u1',
      assistantMessageId: 'a1',
      direction: '直接说破',
      temperature: 1,
    });
    expect(isWriting(phase)).toBe(true);
  });

  it('空闲时也能 launch（手动代笔转交给 AI 的逃生门）', () => {
    const phase = turnReducer(IDLE, { type: 'launch', assistantMessageId: 'a2' });
    expect(phase).toMatchObject({ kind: 'writing', mode: 'assisted', assistantMessageId: 'a2' });
  });
});

describe('turnReducer · 自动模式', () => {
  it('发消息后直接 writing', () => {
    const phase = turnReducer(IDLE, send('auto'));
    expect(phase).toEqual({ kind: 'writing', mode: 'auto', userMessageId: 'u1' });
  });

  it('完成后回到 idle', () => {
    const phase = turnReducer(turnReducer(IDLE, send('auto')), { type: 'complete' });
    expect(phase).toEqual(IDLE);
  });

  it('取消可以打断任何状态', () => {
    const phases: TurnPhase[] = [
      turnReducer(IDLE, send('manual')),
      turnReducer(IDLE, send('assisted')),
      turnReducer(IDLE, send('auto')),
    ];
    phases.forEach((phase) => expect(turnReducer(phase, { type: 'cancel' })).toEqual(IDLE));
  });

  it('writing 状态下 set-direction 无效', () => {
    const writing = turnReducer(IDLE, send('auto'));
    expect(turnReducer(writing, { type: 'set-direction', direction: 'x', temperature: 1 })).toEqual(writing);
  });
});

describe('phaseHint', () => {
  it('三种状态各有提示语', () => {
    expect(phaseHint(turnReducer(IDLE, send('manual')))).toContain('不消耗 token');
    expect(phaseHint(turnReducer(IDLE, send('assisted')))).toContain('方向');
    expect(phaseHint(turnReducer(IDLE, send('auto')))).toContain('正在输入');
    expect(phaseHint(IDLE)).toBeNull();
  });
});
