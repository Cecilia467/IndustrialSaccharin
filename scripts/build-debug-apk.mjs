/**
 * 打两个「可独立安装、不依赖 Metro」的 Android 包：
 *   - arm64-v8a
 *   - universal（armeabi-v7a / arm64-v8a / x86 / x86_64）
 *
 * 为什么不在项目目录直接 `gradlew assembleDebug`：
 * Windows 的 260 字符路径上限 + pnpm 的 `.pnpm/<pkg>@<hash>` 深路径，会让
 * react-native-worklets 等模块的 CMake 生成物路径越界，出现
 * `manifest 'build.ninja' still dirty after 100 tries`。这里把源码复制到
 * 短路径、用 hoisted 依赖布局构建，再把产物拷回 `release/`。
 *
 * 用法（在项目根目录）：
 *   pnpm run build:release（仅签名使用 debug 密钥）或 pnpm run build:debug
 * 每次在 <项目盘符>:\\Build 下新建独立临时工程，包含 CMake 中间文件。
 * PIS_BUILD_ROOT 可指定 Build 内的父目录；不会清空已有目录。
 *
 * 构建结束（无论成功失败）会执行 `gradlew --stop` 结束 Gradle daemon，
 * 避免常驻的 Java 构建进程占用内存。
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const release = process.argv.includes('--release');
const variant = release ? 'release' : 'standalone';
const label = release ? 'release' : 'debug';
const buildDir = path.join(path.parse(root).root, 'Build');
const parent = path.resolve(process.env.PIS_BUILD_ROOT ?? buildDir);
function checkParent(dir) {
  const relative = path.relative(buildDir, dir);
  if (/\s/.test(dir) || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`临时构建目录必须在 ${buildDir} 内且不含空格：${dir}`);
  }
}
checkParent(parent);
mkdirSync(parent, { recursive: true });
checkParent(realpathSync.native(parent));
const buildRoot = mkdtempSync(path.join(parent, 'pis-'));

const SOURCE_FILES = [
  'App.tsx',
  'index.ts',
  'app.json',
  'eas.json',
  'package.json',
  'pnpm-lock.yaml',
  'tsconfig.json',
  'babel.config.js',
  'metro.config.js',
  'tailwind.config.js',
  'global.css',
  'nativewind-env.d.ts',
  '.prettierrc',
  '.prettierignore',
];
const SOURCE_DIRS = ['src', 'scripts'];

function run(command, args, cwd = buildRoot) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} 失败（exit ${result.status}）`);
  }
}

function runResult(command, args, cwd = buildRoot) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  return result.status ?? 1;
}

function copySource() {
  for (const file of SOURCE_FILES) {
    const from = path.join(root, file);
    if (existsSync(from)) copyFileSync(from, path.join(buildRoot, file));
  }
  for (const dir of SOURCE_DIRS) {
    const from = path.join(root, dir);
    if (existsSync(from)) cpSync(from, path.join(buildRoot, dir), { recursive: true, force: true });
  }

  // android/ 里带着 build 中间产物，只复制源码和工程配置
  const skip = ['/android/build', '/android/app/build', '/android/.gradle', '/android/app/.cxx'];
  if (!existsSync(path.join(root, 'android'))) return;
  cpSync(path.join(root, 'android'), path.join(buildRoot, 'android'), {
    recursive: true,
    force: true,
    filter: (source) => {
      const normalized = source.replaceAll('\\', '/');
      return !skip.some((part) => normalized.endsWith(part) || normalized.includes(`${part}/`));
    },
  });
}

function patchJavaHome() {
  const file = path.join(buildRoot, 'android', 'gradle.properties');
  if (!existsSync(file)) return;
  let text = readFileSync(file, 'utf8');
  if (process.env.JAVA_HOME) {
    const javaHome = process.env.JAVA_HOME.replaceAll('\\', '/');
    text = text.replace(/^org\.gradle\.java\.home=.*$/m, `org.gradle.java.home=${javaHome}`);
  } else {
    text = text.replace(/^org\.gradle\.java\.home=.*\r?\n?/m, '');
  }
  writeFileSync(file, text);
}

function configureBuildType() {
  const file = path.join(buildRoot, 'android', 'app', 'build.gradle');
  let text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  const { expo } = JSON.parse(readFileSync(path.join(buildRoot, 'app.json'), 'utf8'));
  if (!text.includes(`applicationId '${expo.android.package}'`)) {
    throw new Error('Android 包名与 app.json 不一致，请先同步本地原生工程（注意备份签名）。');
  }
  if (release) {
    // 只复用签名，不继承 debug 的依赖、清单或开发版 JS 打包参数。
    text += `
android.buildTypes.release {
    signingConfig android.signingConfigs.debug
    debuggable false
    jniDebuggable false
}
afterEvaluate {
    tasks.named('createBundleReleaseJsAndAssets') {
        devEnabled.set(false)
    }
}
`;
    writeFileSync(file, text);
    return;
  }
  const anchor = `    buildTypes {\n        debug {\n            signingConfig signingConfigs.debug\n        }\n`;
  if (!text.includes(anchor)) {
    throw new Error('android/app/build.gradle 结构不符合预期，无法加入 standalone 构建类型');
  }
  text = text.replace(
    anchor,
    `${anchor}        standalone {
            initWith debug
            signingConfig signingConfigs.debug
            matchingFallbacks = ['debug', 'release']
        }
`,
  );
  // RN 跳过 debug 的打包，其他变体默认 --dev false。只为 standalone 内置开发版 JS，
  // 保留 DevMenu / LogBox，且使用 debug 的清单允许连接本地 Metro。
  text += `
android.sourceSets.standalone.manifest.srcFile('src/debug/AndroidManifest.xml')
afterEvaluate {
    tasks.named('createBundleStandaloneJsAndAssets') {
        devEnabled.set(true)
        minifyEnabled.set(false)
    }
}
`;
  writeFileSync(file, text);
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function copyApk(name) {
  const from = path.join(
    buildRoot,
    'android',
    'app',
    'build',
    'outputs',
    'apk',
    variant,
    `app-${variant}.apk`,
  );
  if (!existsSync(from)) throw new Error(`没有找到构建产物：${from}`);
  const to = path.join(root, 'release', name);
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(from, to);
  const size = (statSync(to).size / 1024 / 1024).toFixed(1);
  console.log(`\n✓ ${to}（${size} MB，sha256 ${sha256(to).slice(0, 16)}…）`);
}

/** 构建结束主动停掉 Gradle daemon：它们常驻会占用 1–2 GB 内存 */
function stopBuildProcesses() {
  const androidDir = path.join(buildRoot, 'android');
  const gradlew = path.join(androidDir, 'gradlew.bat');
  if (!existsSync(gradlew)) return;
  console.log('\n$ gradlew --stop（结束 Gradle daemon，释放内存）');
  const result = spawnSync(gradlew, ['--stop'], {
    cwd: androidDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    timeout: 60_000,
  });
  if (result.error) console.warn(`未能结束 Gradle daemon：${result.error.message}`);
}

try {
  console.log(`源码 → ${buildRoot}`);
  copySource();

  const installArgs = [
    'install',
    '--no-frozen-lockfile',
    '--config.node-linker=hoisted',
    '--config.confirmModulesPurge=false',
  ];
  if (
    runResult('pnpm', [...installArgs, '--offline']) !== 0 &&
    runResult('pnpm', [...installArgs, '--prefer-offline', '--registry=https://registry.npmmirror.com']) !== 0
  ) {
    throw new Error('pnpm install 失败');
  }

  if (release) process.env.NODE_ENV = 'production';
  if (!existsSync(path.join(buildRoot, 'android'))) {
    run('pnpm', ['exec', 'expo', 'prebuild', '-p', 'android', '--no-install']);
  }
  patchJavaHome();
  process.env.PIS_CMAKE_STAGING = path.join(buildRoot, 'c');
  run('node', ['scripts/patch-android-staging.mjs']);
  run('node', ['scripts/patch-android-splash.mjs']);
  configureBuildType();

  const androidDir = path.join(buildRoot, 'android');
  const gradlew = path.join(androidDir, 'gradlew.bat');

  const args = release
    ? [':app:assembleRelease', '-PEX_DEV_CLIENT_NETWORK_INSPECTOR=false']
    : ['assembleStandalone'];
  for (const [arch, abis] of [
    ['arm64-v8a', 'arm64-v8a'],
    ['universal', 'armeabi-v7a,arm64-v8a,x86,x86_64'],
  ]) {
    run(gradlew, [...args, `-PreactNativeArchitectures=${abis}`, '--console=plain'], androidDir);
    copyApk(`Saccharin-${label}-${arch}.apk`);
  }

  console.log(`\n全部完成。${label} 包已内置 JS bundle，可直接安装运行，不需要 Metro。`);
} finally {
  try {
    stopBuildProcesses();
  } finally {
    if (path.relative(buildRoot, realpathSync.native(buildRoot)) !== '') {
      throw new Error(`临时目录指向已改变，拒绝清理：${buildRoot}`);
    }
    rmSync(buildRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    console.log(`已清理临时目录：${buildRoot}`);
  }
}
