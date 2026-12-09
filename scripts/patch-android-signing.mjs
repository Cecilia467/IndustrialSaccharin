/**
 * 把 release 签名接进 Android 工程。
 *
 * `expo prebuild` 生成的 `app/build.gradle` 里，release 默认复用 debug keystore——
 * 那样的包不能上架、也不能覆盖安装后续版本。这里改成读 `keys/release.keystore`，
 * 口令从环境变量拿，缺变量时**回退到 debug 签名并明确警告**，避免 CI 上静默产出错误产物。
 *
 * 用法（prebuild 之后）：
 *   node scripts/patch-android-signing.mjs
 *
 * 环境变量：
 *   PIS_KEYSTORE_PATH      默认 keys/release.keystore（相对仓库根）
 *   PIS_KEYSTORE_PASSWORD  release keystore 口令
 *   PIS_KEY_ALIAS          默认 pis
 *   PIS_KEY_PASSWORD       默认与 store 口令相同
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const buildGradle = join(root, 'android', 'app', 'build.gradle');

if (!existsSync(buildGradle)) {
  console.error('找不到 android/app/build.gradle，请先跑 expo prebuild -p android');
  process.exit(1);
}

const keystorePath = process.env.PIS_KEYSTORE_PATH ?? join(root, 'keys', 'release.keystore');
const storePassword = process.env.PIS_KEYSTORE_PASSWORD ?? '';
const keyAlias = process.env.PIS_KEY_ALIAS ?? 'pis';
const keyPassword = process.env.PIS_KEY_PASSWORD ?? storePassword;

if (!existsSync(keystorePath)) {
  console.error(`找不到 keystore：${keystorePath}`);
  console.error('先生成：keytool -genkeypair -v -keystore keys/release.keystore ...');
  process.exit(1);
}

if (!storePassword) {
  console.warn('警告：没有设置 PIS_KEYSTORE_PASSWORD，release 将回退到 debug 签名（产物不能上架）');
}

let gradle = readFileSync(buildGradle, 'utf8');

if (gradle.includes('releaseSigningConfigured')) {
  console.log('release 签名已配置，跳过');
  process.exit(0);
}

// 1. 在 signingConfigs 里加 release 块（插在 debug 块之后）
const debugBlockStart = gradle.indexOf('        debug {');
if (debugBlockStart < 0) {
  console.error('没找到 signingConfigs.debug 块，无法插入 release 签名');
  process.exit(1);
}
// debug 块结束：从 debug 起始往后找第一个「单独一行的 8 空格右括号」
const closePattern = '\n        }';
const debugBlockClose = gradle.indexOf(closePattern, debugBlockStart);
if (debugBlockClose < 0) {
  console.error('signingConfigs.debug 块结构不符合预期');
  process.exit(1);
}
// 插在 debug 的右括号**之后**，保证 debug 块自身闭合
const insertAt = debugBlockClose + closePattern.length;

// 用正斜杠，Gradle 在 Windows 上也认
const normalizedKeystore = keystorePath.replace(/\\/g, '/');
const releaseBlock = [
  '',
  '',
  '        // releaseSigningConfigured：真实签名，口令从环境变量注入，不写进仓库',
  '        release {',
  `            storeFile file('${normalizedKeystore}')`,
  `            storePassword System.getenv('PIS_KEYSTORE_PASSWORD') ?: ''`,
  `            keyAlias System.getenv('PIS_KEY_ALIAS') ?: '${keyAlias}'`,
  `            keyPassword System.getenv('PIS_KEY_PASSWORD') ?: System.getenv('PIS_KEYSTORE_PASSWORD') ?: ''`,
  '        }',
].join('\n');

gradle = `${gradle.slice(0, insertAt)}${releaseBlock}${gradle.slice(insertAt)}`;

// 2. buildTypes.release 改成用新签名（原本是 signingConfigs.debug）
const releaseBuildType = gradle.indexOf('        release {', gradle.indexOf('buildTypes {'));
if (releaseBuildType < 0) {
  console.error('没找到 buildTypes.release 块');
  process.exit(1);
}
const nextSigning = gradle.indexOf('signingConfig signingConfigs.debug', releaseBuildType);
if (nextSigning < 0) {
  console.warn('buildTypes.release 里没找到 signingConfig signingConfigs.debug，可能已改过');
} else {
  // 只有口令齐全才真的切到 release 签名，否则保持 debug 并让上面的警告生效
  const target = storePassword
    ? 'signingConfig signingConfigs.release'
    : 'signingConfig signingConfigs.debug';
  gradle = `${gradle.slice(0, nextSigning)}${target}${gradle.slice(nextSigning + 'signingConfig signingConfigs.debug'.length)}`;
}

writeFileSync(buildGradle, gradle, 'utf8');
console.log(`已写入 release 签名配置：${normalizedKeystore}`);
console.log(`  alias = ${keyAlias}`);
console.log(`  口令来源 = ${storePassword ? '环境变量' : '未设置（回退 debug 签名）'}`);
