const expoConfig = require('eslint-config-expo/flat');

/** @type {import('eslint').Linter.Config[]} */
module.exports = [
  ...expoConfig,
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      '.expo/**',
      '.expo-home/**',
      '.npm-cache/**',
      '.downloads/**',
      'coverage/**',
      '.edge-*/**',
      '**/.edge-*/**',
      'scripts/**',
    ],
  },
  {
    rules: {
      // 路径别名由 tsconfig 解析，ESLint 的分辨器不参与打包
      'import/no-unresolved': 'off',
      // 风格问题，不影响打包与运行时
      '@typescript-eslint/array-type': 'off',
    },
  },
];
