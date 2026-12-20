import { forwardRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import type { Agent, Message } from '@/core/types';

const harness = vi.hoisted(() => ({
  latestProps: null as Record<string, any> | null,
  scrollToIndex: vi.fn(),
  scrollToOffset: vi.fn(),
}));

vi.mock('react-native', async () => {
  const actual = await vi.importActual<typeof import('react-native')>('react-native');
  const FlatList = forwardRef<any, Record<string, any>>((props, ref) => {
    harness.latestProps = props;
    if (ref && typeof ref === 'object') {
      ref.current = {
        scrollToIndex: harness.scrollToIndex,
        scrollToOffset: harness.scrollToOffset,
      };
    }
    return null;
  });
  FlatList.displayName = 'FlatList';

  return { ...actual, FlatList };
});

vi.mock('@/state/useAppStore', () => ({
  useAppStore: (selector: (state: any) => unknown) =>
    selector({ language: 'zh', features: { pagination: true } }),
}));

vi.mock('@/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('./MessageBubble', () => ({ MessageBubble: () => null }));
vi.mock('@/components/empty-state', () => ({ EmptyState: () => null }));

// The component import must follow vi.mock declarations so the FlatList harness is installed first.
// eslint-disable-next-line import/first
import { MessageList } from './MessageList';

const agent: Agent = {
  id: 'agent-1',
  name: '糖精',
  gender: 'female',
  tagline: '',
  persona: '',
  greeting: '',
  temperature: 0.8,
  defaultMode: 'auto',
  createdAt: 0,
  updatedAt: 0,
};

function messages(count = 40): Message[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `m${index}`,
    conversationId: 'c1',
    role: index % 2 === 0 ? 'user' : 'assistant',
    content: `message ${index}`,
    createdAt: index,
    status: 'done',
  }));
}

afterEach(() => {
  harness.latestProps = null;
  harness.scrollToIndex.mockClear();
  harness.scrollToOffset.mockClear();
});

function renderList(focusMessageId?: string) {
  renderToStaticMarkup(
    <MessageList
      messages={messages()}
      agent={agent}
      focusMessageId={focusMessageId}
      onRetry={() => undefined}
    />,
  );
  return harness.latestProps!;
}

function scrollEvent(offset: number, height = 1000) {
  return {
    nativeEvent: {
      contentOffset: { y: offset },
      contentSize: { height, width: 320 },
      layoutMeasurement: { height: 400, width: 320 },
    },
  };
}

const layoutEvent = { nativeEvent: { layout: { height: 400, width: 320 } } };

describe('MessageList initial positioning', () => {
  it('disables edge bounce without disabling message scrolling', () => {
    const props = renderList();
    expect(props).toMatchObject({ bounces: false, overScrollMode: 'never' });
    expect(props.scrollEnabled).not.toBe(false);
  });

  it('ignores the initial offset event, then positions at latest and corrects measurements', () => {
    const props = renderList();
    // Native lists can report offset 0 during mount before layout settles.
    props.onScroll(scrollEvent(0));
    props.onContentSizeChange(320, 1000);
    expect(harness.scrollToOffset).not.toHaveBeenCalled();
    props.onLayout(layoutEvent);
    expect(harness.scrollToOffset).toHaveBeenLastCalledWith({ offset: 600, animated: false });
    props.onScroll(scrollEvent(600, 1400));
    props.onContentSizeChange(320, 1400);
    expect(harness.scrollToOffset).toHaveBeenLastCalledWith({ offset: 1000, animated: false });
    expect(props.data.at(-1).id).toBe('m39');
    expect(props.data).toHaveLength(30);
  });

  it('leaves the viewport alone after a user drags up, and follows again at bottom', () => {
    const props = renderList();
    props.onLayout(layoutEvent);
    props.onContentSizeChange(320, 1000);
    props.onScrollBeginDrag();
    props.onScroll(scrollEvent(200));
    harness.scrollToOffset.mockClear();
    props.onContentSizeChange(320, 1200);
    expect(harness.scrollToOffset).not.toHaveBeenCalled();
    props.onScroll(scrollEvent(800, 1200));
    props.onContentSizeChange(320, 1400);
    expect(harness.scrollToOffset).toHaveBeenLastCalledWith({ offset: 1000, animated: false });
  });

  it('does not lose bottom stickiness when resize reports a stale offset first', () => {
    const props = renderList();
    props.onLayout(layoutEvent);
    props.onContentSizeChange(320, 1000);
    props.onScrollBeginDrag();
    props.onScroll(scrollEvent(600, 1000));
    harness.scrollToOffset.mockClear();

    // Content grows while the native list still reports the previous offset.
    props.onScroll(scrollEvent(600, 1400));
    expect(harness.scrollToOffset).not.toHaveBeenCalled();
    props.onContentSizeChange(320, 1400);
    expect(harness.scrollToOffset).toHaveBeenLastCalledWith({ offset: 1000, animated: false });
  });

  it('keeps search focused on its target through later layout and content changes', () => {
    const props = renderList('m20');
    props.onLayout(layoutEvent);
    props.onContentSizeChange(320, 1000);
    expect(harness.scrollToIndex).toHaveBeenCalledWith({ index: 10, viewPosition: 0.3, animated: false });
    props.onLayout(layoutEvent);
    props.onContentSizeChange(320, 1400);
    expect(harness.scrollToOffset).not.toHaveBeenCalled();
    expect(harness.scrollToIndex).toHaveBeenCalledTimes(1);
  });
});
