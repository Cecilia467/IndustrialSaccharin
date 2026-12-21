import {
  createContext,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from 'react';
import { Platform, TextInput, type TextInputProps } from 'react-native';

type Field = ComponentRef<typeof TextInput>;

// Android 输入法长按退格会连续发事件。只保护同一屏内相邻的删除事件，
// 不拦截点按换框、键盘导航或弹窗主动请求的焦点。
function createEditFocus() {
  let deleting: Field | null = null;
  let expires = 0;
  return {
    mark(field: Field) {
      deleting = field;
      expires = Date.now() + 250;
    },
    reset() {
      deleting = null;
    },
    release(field: Field) {
      if (deleting === field) deleting = null;
    },
    accept(field: Field) {
      if (!deleting || deleting === field) return true;
      if (Date.now() >= expires) {
        deleting = null;
        return true;
      }
      deleting.focus();
      return false;
    },
  };
}

const EditFocus = createContext<ReturnType<typeof createEditFocus> | null>(null);

export function EditFocusScope({ children }: { children: ReactNode }) {
  const [focus] = useState(createEditFocus);
  return <EditFocus.Provider value={focus}>{children}</EditFocus.Provider>;
}

export function EditText({ ref, ...props }: TextInputProps & { ref?: Ref<Field> }) {
  const focus = useContext(EditFocus);
  const input = useRef<Field | null>(null);
  const rejected = useRef(false);
  useImperativeHandle(ref, () => input.current!, []);
  useLayoutEffect(() => {
    const field = input.current;
    if (focus && field) return () => focus.release(field);
  }, [focus]);

  if (Platform.OS !== 'android' || !focus) return <TextInput {...props} ref={input} />;
  return (
    <TextInput
      {...props}
      ref={input}
      onTouchStart={(event) => {
        focus.reset();
        props.onTouchStart?.(event);
      }}
      onKeyDown={(event) => {
        const { key } = event.nativeEvent;
        if (key === 'Backspace' || key === 'Delete') {
          if (!rejected.current && input.current?.isFocused()) focus.mark(input.current);
        } else focus.reset();
        props.onKeyDown?.(event);
      }}
      onKeyPress={(event) => {
        if (!rejected.current && input.current?.isFocused() && event.nativeEvent.key === 'Backspace') {
          focus.mark(input.current);
        }
        props.onKeyPress?.(event);
      }}
      onFocus={(event) => {
        if (props.autoFocus) focus.reset();
        rejected.current = !!input.current && !focus.accept(input.current);
        if (!rejected.current) props.onFocus?.(event);
      }}
      onChangeText={(text) => {
        // 焦点恢复前，原生层可能已经排入下一次退格；不要写回错误的受控字段。
        if (rejected.current) return;
        if (input.current?.isFocused()) {
          if (props.value != null && text.length < props.value.length) focus.mark(input.current);
          else focus.reset();
        }
        props.onChangeText?.(text);
      }}
    />
  );
}
