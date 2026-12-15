# 项目规则（自动化代理）

## 构建

- 任何构建（debug / release / Web / 原生）结束后，必须主动结束本次构建启动的进程，释放内存：
  在 `android/` 下执行 `gradlew --stop` 停掉 Gradle daemon；若仍有本工程遗留的
  Kotlin / CMake / ninja / clang 子进程，一并终止。
- debug 测试包统一用 `pnpm run build:debug`：内置 JS bundle，一次产出 arm64-v8a 与
  universal 两个包，产物放在 `release/`。不要用普通 `assembleDebug`（需要 Metro）。
