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
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const STAGING_DIR = process.env.PIS_CMAKE_STAGING ?? 'C:/cm';
const root = process.cwd();
const buildGradle = join(root, 'android', 'app', 'build.gradle');
const manifest = join(process.cwd(), 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!existsSync(buildGradle)) {
  console.error('找不到 android/app/build.gradle，请先跑 expo prebuild -p android');
  process.exit(1);
}

let gradle = readFileSync(buildGradle, 'utf8');

if (gradle.includes('buildStagingDirectory')) {
  console.log('buildStagingDirectory 已存在，跳过');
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
  writeFileSync(buildGradle, gradle, 'utf8');
  console.log(`已写入 buildStagingDirectory = ${STAGING_DIR}`);
}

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
  let text = readFileSync(file, 'utf8');
  if (text.includes('buildStagingDirectory')) {
    console.log(`${rel}: 已有 buildStagingDirectory，跳过`);
    continue;
  }
  const anchor = '    externalNativeBuild {\n        cmake {\n            path = file("CMakeLists.txt")';
  const index = text.indexOf(anchor);
  if (index < 0) {
    console.warn(`警告：${rel} 结构不符合预期，未注入 staging`);
    continue;
  }
  const injected = anchor.replace(
    'path = file("CMakeLists.txt")',
    'path = file("CMakeLists.txt")\n            // Windows 260 字符路径上限：staging 挪到短路径（patch-android-staging 注入）\n            buildStagingDirectory = file("C:/cm/' +
      rel.split('/')[1] +
      '")',
  );
  text = text.replace(anchor, injected);
  writeFileSync(file, text);
  console.log(`${rel}: 已注入 buildStagingDirectory`);
}
