# 项目规则（自动化代理）

## 每次更改后的交付流程

1. 完成更改并运行相关检查后，必须执行 `pnpm run build:release`，每次都要重新构建两个
   Android Release 安装包：`release/Saccharin-release-arm64-v8a.apk` 和
   `release/Saccharin-release-universal.apk`（armeabi-v7a / arm64-v8a / x86 / x86_64）。
2. 两包只使用 debug 密钥签名，构建类型必须为 Release。确认签名、ABI、内置生产 JS 和
   非 debuggable 状态；不得启用或打入调试器、React Native 开发菜单、LogBox 或网络检查器。
   不得以 Debug 或 standalone 构建替代。
3. 构建、验证并清理完成后，审查本次改动，提交并推送到当前分支的上游。不要提交 APK、
   签名密钥或无关的本地改动。若构建或验证失败，先修复并重新构建；无法完成时如实报告。

## 构建与清理

- 任何构建（debug / release / Web / 原生）结束后，必须主动结束本次构建启动的进程，释放内存：
  在 `android/` 下执行 `gradlew --stop` 停掉 Gradle daemon；若仍有本工程遗留的
  Kotlin / CMake / ninja / clang 子进程，一并终止。
- 仅在另需 debug 测试包时使用 `pnpm run build:debug`：内置 JS bundle，一次产出 arm64-v8a 与
  universal 两个包，产物放在 `release/`。不要用普通 `assembleDebug`（需要 Metro）。
