import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';

import { ApiError, describeThrown } from '@/core/errors';
import { createId } from '@/core/ids';
import { buildChatRequest } from '@/core/prompt';
import type { Conversation, DriveMode, Message, ProviderConfig } from '@/core/types';
import { IDLE, isWriting, turnReducer } from '@/core/turn';
import { pickProvider } from '@/core/providers';
import { runChat } from '@/services/llm';
import { readApiKey } from '@/services/vault';
import { useAppStore } from '@/state/useAppStore';

const FLUSH_INTERVAL = 60;

function nowId(prefix: string) {
  return createId(prefix);
}

/**
 * 会话回合控制器：把「三种模式」的差异收敛在一个 hook 里。
 * UI 只负责展示 phase 与调用动作，不关心协议与流式细节。
 */
export function useChatTurn(conversationId: string) {
  const [phase, dispatch] = useReducer(turnReducer, IDLE);

  const abortRef = useRef<AbortController | null>(null);
  const bufferRef = useRef('');
  const rafRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const conversation = useAppStore((s) => s.conversations.find((c) => c.id === conversationId));
  const agent = useAppStore((s) => s.agents.find((a) => a.id === conversation?.agentId));
  const providers = useAppStore((s) => s.providers);
  const activeProviderId = useAppStore((s) => s.activeProviderId);

  const boundProviderId = agent?.providerId;
  const conversationProviderId = conversation?.providerId;

  const provider = useMemo<ProviderConfig | null>(
    () =>
      pickProvider({
        providers,
        activeProviderId,
        conversationProviderId,
        agentProviderId: boundProviderId,
      }),
    [providers, activeProviderId, conversationProviderId, boundProviderId],
  );

  const stopFlush = useCallback(() => {
    if (rafRef.current) {
      clearInterval(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const abort = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopFlush();
  }, [stopFlush]);

  useEffect(() => () => abort(), [abort]);

  const getConversation = useCallback((): Conversation | undefined => {
    return useAppStore.getState().conversations.find((c) => c.id === conversationId);
  }, [conversationId]);

  const append = useCallback(
    (message: Message) => useAppStore.getState().appendMessage(conversationId, message),
    [conversationId],
  );

  const patch = useCallback(
    (messageId: string, changes: Partial<Message>) =>
      useAppStore.getState().updateMessage(conversationId, messageId, changes),
    [conversationId],
  );

  /**
   * 统一的生成入口：自动 / 辅助 / 重试都走这里。
   * 先落一条 streaming 占位消息，再逐块刷新字符。
   */
  const generate = useCallback(
    async (options: {
      mode: DriveMode;
      direction?: string;
      temperature?: number;
      /** 本次生成临时指定接口（换参数重跑用） */
      providerId?: string;
    }) => {
      const state = useAppStore.getState();
      const currentAgent = state.agents.find((a) => a.id === agent?.id);
      const currentConversation = getConversation();
      if (!currentAgent || !currentConversation) return;

      const assistantId = nowId('msg');
      const placeholder: Message = {
        id: assistantId,
        conversationId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        status: 'streaming',
        meta: {
          mode: options.mode,
          direction: options.direction,
          temperature: options.temperature,
        },
      };
      append(placeholder);
      dispatch({ type: 'launch', assistantMessageId: assistantId });

      const fail = (error: unknown) => {
        const apiError = error instanceof ApiError ? error : describeThrown(error);
        const content = (bufferRef.current || '').trim();

        // 中途停止且一个字都没出：直接把占位消息撤掉，不留下空气泡
        if (apiError.kind === 'aborted' && !content) {
          useAppStore.getState().removeMessage(conversationId, assistantId);
          dispatch({ type: 'complete' });
          return;
        }

        patch(assistantId, {
          status: apiError.kind === 'aborted' ? 'done' : 'error',
          content,
          error: apiError.kind === 'aborted' ? undefined : apiError.message,
          meta: {
            ...placeholder.meta,
            mode: options.mode,
            direction: options.direction,
            stopped: apiError.kind === 'aborted' ? true : undefined,
          },
        });
        dispatch({ type: 'complete' });
      };

      // 本次生成使用的接口：显式指定 > 会话绑定 > 智能体 > 默认
      const effectiveProvider = options.providerId
        ? (state.providers.find((item) => item.id === options.providerId) ?? null)
        : provider;

      if (!effectiveProvider) {
        fail(new ApiError('bad-request', '未配置接口，请在「设置 → 接口」中添加。'));
        return;
      }

      const apiKey = await readApiKey(effectiveProvider.id);
      if (!apiKey) {
        fail(new ApiError('auth', '该接口未填写 API Key，请在「设置 → 接口」中补充。'));
        return;
      }

      const freshConversation =
        state.conversations.find((c) => c.id === conversationId) ?? currentConversation;

      // 排除刚插入的占位消息本身
      const history = freshConversation.messages
        .filter((m) => m.id !== assistantId)
        .map((m) => ({
          role: m.role,
          content: m.content,
          status: m.status,
          images: m.images,
        }));

      const request = buildChatRequest({
        agent: currentAgent,
        mode: options.mode,
        history,
        direction: options.direction,
        temperature: options.temperature,
        providerKind: effectiveProvider.kind,
        maxTokens: effectiveProvider.maxTokens,
        stream: state.capabilities.streaming,
        contextLimit: state.contextLimit,
        promptConfig: state.promptConfig,
        capabilities: {
          thinking: state.capabilities.thinking,
          thinkingEffort: state.capabilities.thinkingEffort,
        },
      });

      const controller = new AbortController();
      abortRef.current = controller;
      bufferRef.current = '';

      const startedAt = Date.now();
      let usage: { input?: number; output?: number; cached?: number } | undefined;
      const reasoningRef2 = { current: '' };
      // 关掉「思考」后，即便服务商仍然回 reasoning_content，也不接收、不展示
      const thinkingOn = state.capabilities.thinking;

      stopFlush();
      rafRef.current = setInterval(() => {
        if (!bufferRef.current && !(thinkingOn && reasoningRef2.current)) return;
        patch(assistantId, {
          content: bufferRef.current,
          ...(thinkingOn && reasoningRef2.current
            ? {
                meta: {
                  mode: options.mode,
                  direction: options.direction,
                  temperature: options.temperature,
                  reasoning: reasoningRef2.current,
                },
              }
            : {}),
        });
      }, FLUSH_INTERVAL);

      try {
        const result = await runChat({
          provider: effectiveProvider,
          apiKey,
          request,
          signal: controller.signal,
          timeoutMs: state.requestTimeoutMs,
          maxRetries: state.retryCount,
          onDelta: (text) => {
            bufferRef.current += text;
          },
          onUsage: (value) => {
            usage = value;
          },
          onReasoning: (text) => {
            // 没开思考就当没收到：不展示，也不落库
            if (!thinkingOn) return;
            if (reasoningRef2.current.length < 4000) reasoningRef2.current += text;
          },
        });

        stopFlush();
        const finalText = (result.text || bufferRef.current).trim();
        const latencyMs = Date.now() - startedAt;
        const totalTokens = (usage?.input ?? 0) + (usage?.output ?? 0);
        patch(assistantId, {
          content: finalText,
          status: 'done',
          meta: {
            mode: options.mode,
            direction: options.direction,
            temperature: request.temperature,
            model: effectiveProvider.model,
            providerId: effectiveProvider.id,
            latencyMs,
            tokens: totalTokens || undefined,
            inputTokens: usage?.input,
            cachedTokens: usage?.cached,
            reasoning: reasoningRef2.current.trim() || undefined,
          },
        });

        // 独立账本：即便之后清空对话，用量仍然保留
        useAppStore.getState().recordUsage({
          id: nowId('usage'),
          at: Date.now(),
          model: effectiveProvider.model,
          providerId: effectiveProvider.id,
          conversationId,
          inputTokens: usage?.input,
          outputTokens: usage?.output,
          cachedTokens: usage?.cached,
          tokens: totalTokens,
          latencyMs,
        });
      } catch (error) {
        stopFlush();
        fail(error);
      } finally {
        abortRef.current = null;
        dispatch({ type: 'complete' });
      }
    },
    [agent?.id, append, conversationId, getConversation, patch, provider, stopFlush],
  );

  /** 用户发出一条消息 */
  const send = useCallback(
    (text: string, images?: string[]) => {
      const content = text.trim();
      const attachments = (images ?? []).filter(Boolean).slice(0, 1);
      const currentConversation = getConversation();
      if ((!content && attachments.length === 0) || !currentConversation) return;
      if (!isWriting(phase) && phase.kind !== 'idle') return;

      const userMessage: Message = {
        id: nowId('msg'),
        conversationId,
        role: 'user',
        content,
        createdAt: Date.now(),
        status: 'done',
        meta: { mode: currentConversation.mode },
        ...(attachments.length ? { images: attachments } : {}),
      };
      append(userMessage);

      if (!currentConversation.title.startsWith('与') || currentConversation.messages.length <= 1) {
        const title = content.length > 22 ? `${content.slice(0, 22)}…` : content;
        useAppStore.getState().renameConversation(conversationId, title);
      }

      const temperature = agent?.temperature ?? 0.8;
      dispatch({ type: 'send', mode: currentConversation.mode, userMessageId: userMessage.id, temperature });

      if (currentConversation.mode === 'auto') {
        void generate({ mode: 'auto', temperature });
      }
    },
    [agent?.temperature, append, conversationId, generate, getConversation, phase],
  );

  /** 手动模式：用户以角色口吻代笔 */
  const submitManualReply = useCallback(
    (text: string) => {
      const content = text.trim();
      if (!content || phase.kind !== 'awaiting-manual') return;

      const message: Message = {
        id: nowId('msg'),
        conversationId,
        role: 'assistant',
        content,
        createdAt: Date.now(),
        status: 'done',
        meta: { mode: 'manual', authoredByUser: true },
      };
      append(message);
      dispatch({ type: 'manual-submit' });
    },
    [append, conversationId, phase.kind],
  );

  /** 辅助模式：更新导演方向 */
  const setDirection = useCallback(
    (direction: string, temperature: number) => {
      if (phase.kind !== 'awaiting-direction') return;
      dispatch({ type: 'set-direction', direction, temperature });
    },
    [phase.kind],
  );

  /** 辅助模式：带方向出发 */
  const launchAssisted = useCallback(() => {
    if (phase.kind !== 'awaiting-direction') return;
    void generate({
      mode: 'assisted',
      direction: phase.direction,
      temperature: phase.temperature,
    });
  }, [generate, phase]);

  /** 出错消息重试：沿用原来的模式 / 方向 / 温度 */
  const retry = useCallback(
    (assistantMessageId: string) => {
      const current = getConversation();
      const target = current?.messages.find((m) => m.id === assistantMessageId);
      if (!target) return;
      useAppStore.getState().removeMessage(conversationId, assistantMessageId);
      void generate({
        mode: target.meta?.mode ?? current?.mode ?? 'auto',
        direction: target.meta?.direction,
        temperature: target.meta?.temperature,
      });
    },
    [conversationId, generate, getConversation],
  );

  /** 重新生成某条回复：丢掉它和它之后的所有消息，再按原模式重跑 */
  const regenerate = useCallback(
    (assistantMessageId: string, overrides?: { temperature?: number; providerId?: string }) => {
      const current = getConversation();
      const target = current?.messages.find((m) => m.id === assistantMessageId);
      if (!current || !target) return;
      useAppStore.getState().deleteMessagesFrom(conversationId, assistantMessageId);
      void generate({
        mode: target.meta?.mode ?? current.mode,
        direction: target.meta?.direction,
        temperature: overrides?.temperature ?? target.meta?.temperature,
        providerId: overrides?.providerId,
      });
    },
    [conversationId, generate, getConversation],
  );

  /**
   * 编辑我的消息并重发：改内容 → 截断它之后的消息 → 按当前模式继续。
   * 手动模式会重新进入「等你代笔」，辅助模式会重新等你给方向。
   */
  const resendFrom = useCallback(
    (userMessageId: string, text: string) => {
      const content = text.trim();
      const current = getConversation();
      const index = current?.messages.findIndex((m) => m.id === userMessageId) ?? -1;
      if (!content || !current || index < 0) return;

      const store = useAppStore.getState();
      store.updateMessage(conversationId, userMessageId, { content });
      const next = current.messages[index + 1];
      if (next) store.deleteMessagesFrom(conversationId, next.id);

      const temperature = agent?.temperature ?? 0.8;
      dispatch({ type: 'cancel' });
      if (current.mode === 'auto') {
        void generate({ mode: 'auto', temperature });
      } else {
        dispatch({ type: 'send', mode: current.mode, userMessageId, temperature });
      }
    },
    [agent?.temperature, conversationId, generate, getConversation],
  );

  const stop = useCallback(() => {
    abort();
    dispatch({ type: 'cancel' });
  }, [abort]);

  /** 手动模式里的逃生门：这一轮不想自己写，切回模型生成 */
  const delegateToAI = useCallback(() => {
    dispatch({ type: 'cancel' });
    void generate({ mode: 'auto', temperature: agent?.temperature ?? 0.8 });
  }, [agent?.temperature, generate]);

  return {
    phase,
    conversation,
    agent,
    provider,
    send,
    submitManualReply,
    setDirection,
    launchAssisted,
    retry,
    regenerate,
    resendFrom,
    stop,
    delegateToAI,
    isStreaming: phase.kind === 'writing',
  };
}

export type ChatTurnController = ReturnType<typeof useChatTurn>;
