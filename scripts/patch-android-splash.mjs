/**
 * 移除 Android 冷启动时的白色 splash 占位。
 *
 * `expo prebuild` 默认生成白底 `splashscreen_logo` 与 `#FFFFFF` 的
 * `Theme.App.SplashScreen`，深色应用启动时会先闪一块白色占位。
 * 这里把启动主题改回 `AppTheme`（`#121212`），并删掉不再引用的白色资源。
 *
 * 用法（prebuild 之后）：
 *   node scripts/patch-android-splash.mjs
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const manifest = join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const resDir = join(root, 'android', 'app', 'src', 'main', 'res');

if (!existsSync(manifest)) {
  console.error('找不到 android/app/src/main/AndroidManifest.xml，请先跑 expo prebuild -p android');
  process.exit(1);
}

// 1. Activity 直接用深色主题，不再经过白色 splash 主题
const manifestXml = readFileSync(manifest, 'utf8');
const nextManifest = manifestXml.replace(
  'android:theme="@style/Theme.App.SplashScreen"',
  'android:theme="@style/AppTheme"',
);
if (nextManifest !== manifestXml) writeFileSync(manifest, nextManifest);

// 2. 去掉 splash 主题与白底颜色
const stylesPath = join(resDir, 'values', 'styles.xml');
if (existsSync(stylesPath)) {
  const styles = readFileSync(stylesPath, 'utf8');
  const nextStyles = styles.replace(/\s*<style name="Theme\.App\.SplashScreen"[\s\S]*?<\/style>/, '');
  if (nextStyles !== styles) writeFileSync(stylesPath, nextStyles);
}

const colorsPath = join(resDir, 'values', 'colors.xml');
if (existsSync(colorsPath)) {
  const colors = readFileSync(colorsPath, 'utf8');
  const nextColors = colors.replace(/\s*<color name="splashscreen_background">[^<]*<\/color>/, '');
  if (nextColors !== colors) writeFileSync(colorsPath, nextColors);
}

// 3. 删除各密度的白色 splash 图，避免残留资源参与打包
for (const density of [
  'drawable-mdpi',
  'drawable-hdpi',
  'drawable-xhdpi',
  'drawable-xxhdpi',
  'drawable-xxxhdpi',
]) {
  const logo = join(resDir, density, 'splashscreen_logo.png');
  if (existsSync(logo)) rmSync(logo);
}

// 4. 自适应图标背景原本是 splash 的 layer-list，删掉 splash 资源后会引用缺失文件
const launcherBackground = join(resDir, 'drawable', 'ic_launcher_background.xml');
if (existsSync(launcherBackground)) {
  const content = readFileSync(launcherBackground, 'utf8');
  if (content.includes('splashscreen_')) {
    writeFileSync(
      launcherBackground,
      '<layer-list xmlns:android="http://schemas.android.com/apk/res/android">\n' +
        '  <item android:drawable="@color/activityBackground"/>\n' +
        '</layer-list>\n',
    );
  }
}

console.log('已移除 Android 白色 splash，启动窗口直接使用 #121212。');
