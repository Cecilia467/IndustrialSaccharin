import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TextInputProps } from 'react-native';
import { renderMarkup } from '@/test/render';
import { EditFocusScope } from './edit-focus';
import { Input } from './input';
import { Textarea } from './textarea';

const { inputs, restore } = vi.hoisted(() => ({ inputs: [] as TextInputProps[], restore: vi.fn() }));

vi.mock('react-native', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  Platform: { OS: 'android' },
  TextInput: ({ ref, ...props }: TextInputProps & { ref: { current: unknown } }) => {
    ref.current = { focus: restore, isFocused: () => true };
    inputs.push(props);
    return null;
  },
}));

function form() {
  const change = vi.fn();
  renderMarkup(
    <EditFocusScope>
      <Textarea value="a" onChangeText={change} />
      <Input value="KEEP" onChangeText={change} />
    </EditFocusScope>,
  );
  return { first: inputs[0]!, second: inputs[1]!, change };
}

describe('Android 删除时的输入焦点', () => {
  afterEach(() => {
    inputs.length = 0;
    restore.mockClear();
    vi.useRealTimers();
  });

  it('删空后继续退格，恢复原焦点且忽略另一框排队的删除', () => {
    const { first, second, change } = form();
    first.onChangeText?.('');
    second.onFocus?.({} as never);
    second.onChangeText?.('KE');
    expect(restore).toHaveBeenCalledOnce();
    expect(change.mock.calls).toEqual([['']]);
    second.onTouchStart?.({} as never);
    second.onFocus?.({} as never);
    second.onChangeText?.('KEE');
    expect(change).toHaveBeenLastCalledWith('KEE');
  });

  it('空框退格也会保护；停止删除后允许正常移焦', () => {
    vi.useFakeTimers();
    const { first, second } = form();
    second.onKeyPress?.({ nativeEvent: { key: 'Backspace' } } as never);
    first.onFocus?.({} as never);
    expect(restore).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(300);
    first.onFocus?.({} as never);
    expect(restore).toHaveBeenCalledOnce();
  });

  it('主动按 Tab 换框不会被拦截', () => {
    const { first, second } = form();
    first.onChangeText?.('');
    first.onKeyDown?.({ nativeEvent: { key: 'Tab' } } as never);
    second.onFocus?.({} as never);
    expect(restore).not.toHaveBeenCalled();
  });
});
