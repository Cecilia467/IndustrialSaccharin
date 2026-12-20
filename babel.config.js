module.exports = function (api) {
  api.cache(true);
  // NativeWind 会丢掉 LogBox 的 Pressable 函数式 style，露出白色底层，导致白字不可读。
  // 仅让 RN 自带的 LogBox 使用原生 JSX，保留其按下态、关闭按钮和点击调试行为。
  // Metro 计算缓存键时不传文件名，不能直接把正则传给 Babel。
  const isLogBox = (filename = '') => /[\\/]react-native[\\/]Libraries[\\/]LogBox[\\/]/.test(filename);
  return {
    overrides: [
      { test: isLogBox, presets: ['babel-preset-expo'] },
      {
        exclude: isLogBox,
        presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
      },
    ],
  };
};
