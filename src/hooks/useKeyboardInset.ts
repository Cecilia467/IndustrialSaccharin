import { useEffect, useRef, useState } from 'react';
import { Dimensions, Keyboard, Platform, type KeyboardEvent } from 'react-native';

import { keyboardInsetFor, type KeyboardPlatform } from '@/core/keyboard';

function platformName(): KeyboardPlatform {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

export interface KeyboardState {
  /** 需要给内容补的下边距（已经扣掉安全区、也判断过系统有没有压窗口） */
  inset: number;
  visible: boolean;
}

/**
 * 键盘弹出时内容需要让出的高度。
 *
 * `bottomInset` 传 SafeAreaView 已消费的底部安全区（`useSafeAreaInsets().bottom`），
 * 否则 iOS 上会多让出一截（键盘高度里已经含 Home Indicator）。
 */
export function useKeyboardInset(bottomInset: number): KeyboardState {
  const [state, setState] = useState<KeyboardState>({ inset: 0, visible: false });
  const restWindowHeight = useRef(Dimensions.get('window').height);
  const visibleRef = useRef(false);

  useEffect(() => {
    const platform = platformName();
    if (platform === 'web') return;

    const showEvent = platform === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = platform === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (event: KeyboardEvent) => {
      visibleRef.current = true;
      const keyboardHeight = event.endCoordinates?.height ?? 0;
      const inset = keyboardInsetFor({
        platform,
        keyboardHeight,
        bottomInset,
        restWindowHeight: restWindowHeight.current,
        currentWindowHeight: Dimensions.get('window').height,
      });
      setState({ inset, visible: true });
    };

    const onHide = () => {
      visibleRef.current = false;
      setState({ inset: 0, visible: false });
    };

    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);

    // 键盘收起时的窗口高度才是「静息高度」；Android 分屏 / 旋转后也要更新
    const dimensionsSub = Dimensions.addEventListener(
      'change',
      ({ window }: { window: { height: number } }) => {
        if (!visibleRef.current) restWindowHeight.current = window.height;
      },
    );

    return () => {
      showSub.remove();
      hideSub.remove();
      dimensionsSub.remove();
    };
  }, [bottomInset]);

  return state;
}
