import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // core/ 用 .test.ts，组件用 .test.tsx（react-dom/server 静态渲染，不需要 jsdom）
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['src/test/setup.ts'],
    // threads 而不是 forks：避免在受限环境里 fork 子进程
    pool: 'threads',
  },
  // 组件里的 JSX 默认走 nativewind 的 jsxImportSource（构建期用），测试里改回 react
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'react' },
  },
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(__dirname, 'src') },
      // node 下没有原生渲染层：react-native 换成 react-native-web（仅在测试里生效）
      { find: /^react-native$/, replacement: 'react-native-web' },
      // 图标按文件引入，统一指向桩件
      {
        find: /^lucide-react-native(\/icons\/.*)?$/,
        replacement: path.resolve(__dirname, 'src/test/lucide-stub.tsx'),
      },
      // safe-area 的 node 入口是未编译源码，测试里退化成普通 View
      {
        find: /^react-native-safe-area-context$/,
        replacement: path.resolve(__dirname, 'src/test/safe-area-stub.tsx'),
      },
    ],
  },
});
