import { createContext, useContext } from 'react';

/** 让嵌套的 <Text> 自动继承外层排版（React Native Reusables 的 Text 继承机制） */
export const TextClassContext = createContext<string | undefined>(undefined);

export function useTextClassContext() {
  return useContext(TextClassContext);
}
