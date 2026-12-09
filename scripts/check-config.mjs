import { spawnSync } from 'node:child_process';
import path from 'node:path';

/** 校验 Expo 配置可解析、关键字段齐全（跨平台，不依赖 shell 重定向）。 */
// 直接调用本地 CLI 入口，避免 shell 依赖（Windows / Linux 行为一致）
const cli = path.resolve('node_modules/expo/bin/cli');
const result = spawnSync(process.execPath, [cli, 'config', '--type', 'public', '--json'], {
  encoding: 'utf8',
  env: { ...process.env, EXPO_NO_TELEMETRY: '1' },
});

if (result.status !== 0) {
  console.error(result.stderr || result.stdout);
  process.exit(1);
}

const raw = result.stdout ?? '';
const start = raw.indexOf('{');
if (start === -1) {
  console.error('没有从 expo config 得到 JSON 输出');
  process.exit(1);
}

let config;
try {
  config = JSON.parse(raw.slice(start));
} catch {
  console.error('expo config 输出不是合法 JSON');
  process.exit(1);
}

const problems = [];
if (!config.name) problems.push('缺少 name');
if (!config.slug) problems.push('缺少 slug');
if (!config.sdkVersion) problems.push('缺少 sdkVersion');
for (const platform of ['ios', 'android', 'web']) {
  if (!Array.isArray(config.platforms) || !config.platforms.includes(platform)) {
    problems.push(`平台缺失：${platform}`);
  }
}
if (!Array.isArray(config.plugins)) problems.push('缺少 plugins 数组');

if (problems.length > 0) {
  console.error('Expo 配置校验失败：');
  problems.forEach((problem) => console.error(` - ${problem}`));
  process.exit(1);
}

console.log(
  `Expo 配置校验通过：${config.name} / SDK ${config.sdkVersion} / 平台 ${config.platforms.join(', ')} / 插件 ${config.plugins.length} 个`,
);
