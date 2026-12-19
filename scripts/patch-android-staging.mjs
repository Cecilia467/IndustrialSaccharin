/**
 * `expo prebuild` 之后给 Android 工程打两个本地补丁。
 *
 * 1. CMake 中转目录挪到短路径。
 *    Windows 默认 260 字符路径上限，React Native 的 codegen 会生成
 *    `...\.cxx\<hash>\arm64-v8a\<lib>_autolinked_build\CMakeFiles\...dir\C_/...`
 *    这种深路径，ninja 直接报 `mkdir ... No such file or directory`。
 * 2. （可选）确认 windowSoftInputMode 是 adjustResize——Android 15 之前靠它压窗口，
 *    edge-to-edge 之后由 app 自己按键盘高度让位（见 src/core/keyboard.ts）。
 *
 * 用法：npx expo prebuild -p android --no-install && node scripts/patch-android-staging.mjs
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, parse } from 'node:path';

const root = process.cwd();
const STAGING_DIR = (
  process.env.PIS_CMAKE_STAGING ?? join(parse(root).root, 'Build', 'pis-cmake')
).replaceAll('\\', '/');
const buildGradle = join(root, 'android', 'app', 'build.gradle');
const manifest = join(process.cwd(), 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!existsSync(buildGradle)) {
  console.error('找不到 android/app/build.gradle，请先跑 expo prebuild -p android');
  process.exit(1);
}

let gradle = readFileSync(buildGradle, 'utf8');

if (gradle.includes('buildStagingDirectory')) {
  gradle = gradle.replace(/buildStagingDirectory\s+["'][^"']+["']/, `buildStagingDirectory "${STAGING_DIR}"`);
} else {
  const anchor = "    namespace '";
  const index = gradle.indexOf(anchor);
  if (index < 0) {
    console.error('没找到 namespace 行，无法插入 buildStagingDirectory');
    process.exit(1);
  }
  const lineEnd = gradle.indexOf('\n', index);
  const block = [
    '',
    '    // Windows 260 字符路径上限：把 CMake 中转目录放到短路径，避免 codegen 深路径 mkdir 失败',
    '    externalNativeBuild {',
    '        cmake {',
    `            buildStagingDirectory "${STAGING_DIR}"`,
    '        }',
    '    }',
  ].join('\n');
  gradle = `${gradle.slice(0, lineEnd)}\n${block}\n${gradle.slice(lineEnd + 1)}`;
}
// 让 CMake 在 Ninja 触及 Windows 路径上限前，先将 codegen 的深层目录名替换为哈希。
if (!gradle.includes('CMAKE_OBJECT_PATH_MAX')) {
  const anchor = '    defaultConfig {';
  if (!gradle.includes(anchor)) throw new Error('找不到 Android defaultConfig');
  gradle = gradle.replace(
    anchor,
    `${anchor}\n        externalNativeBuild {\n            cmake {\n                arguments "-DCMAKE_OBJECT_PATH_MAX=230"\n            }\n        }`,
  );
}
writeFileSync(buildGradle, gradle, 'utf8');
console.log(`已写入 buildStagingDirectory = ${STAGING_DIR}`);

if (existsSync(manifest)) {
  const xml = readFileSync(manifest, 'utf8');
  if (xml.includes('android:windowSoftInputMode="adjustResize"')) {
    console.log('windowSoftInputMode 已是 adjustResize');
  } else {
    console.warn('警告：AndroidManifest 里的 windowSoftInputMode 不是 adjustResize');
  }
}

// 3. 第三方带 C++ 的 RN 库（reanimated / worklets）也有自己的 .cxx 中转目录，
//    同样会踩 Windows 260 字符路径上限，一并把 staging 挪到短路径。
const thirdParty = [
  'node_modules/react-native-reanimated/android/build.gradle.kts',
  'node_modules/react-native-worklets/android/build.gradle.kts',
];
for (const rel of thirdParty) {
  const file = join(root, rel);
  if (!existsSync(file)) continue;
  const text = readFileSync(file, 'utf8');
  const staging = `buildStagingDirectory = file("${STAGING_DIR}/${rel.split('/')[1]}")`;
  const updated = text.includes('buildStagingDirectory')
    ? text.replace(/buildStagingDirectory\s*=\s*file\("[^"]+"\)/, staging)
    : text.replace('path = file("CMakeLists.txt")', `$&\n            ${staging}`);
  if (!updated.includes(staging)) throw new Error(`${rel}: 无法配置 CMake 中转目录`);
  if (updated === text) continue;
  // pnpm 可能硬链接到共享存储，替换文件而非原地写入。
  writeFileSync(`${file}.tmp`, updated, 'utf8');
  renameSync(`${file}.tmp`, file);
  console.log(`${rel}: 已注入 buildStagingDirectory`);
}
