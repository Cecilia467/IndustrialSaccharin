# Saccharin（糖精）

只专注于聊天互动的大模型移动客户端

## 生成式人工智能使用披露

该项目本质是 AI Slop，我不建议你化身肉编器直接阅读项目代码，以免你不小心吃到屎。

区别于某些装货，我们负责任地披露项目的主要代码使用以下模型生成：

- GPT-6.1-Sol
- GPT-6.2-Sol
- DeepSeek-v4.1-Flash-1017

你可以自行携带你的 Agent 加入这个大模型竞技场，但如果你使用纯 AI 发布Issue 和 Pull Request ，那我会[*说了一些关于家人的文明用语]

## 快速开始

1. 按照设备架构选择 Releases 里的安装包，本项目只提供 ```arm64``` 和 ```universal``` 安卓构建包。如果你的设备不是 ```arm64``` 架构，请选用 ```universal``` 安装包或按下文构建指南自行构建。

2. 新建一个智能体，只需要填写名字和基础人设即可开始对话，同时可选填头像、开场白、语气示例与记忆卡等进阶配置。

3. 前往```设置 - 模型接口```填写 Base URL、API Key 和模型名称。项目支持 ```OpenAI 兼容```和 ```Anthropic``` 接口，一般情况下选择 ```OpenAI 兼容```即可。

4. （可选）调整一些进阶设置，如默认温度和最大输出 Token。通常保持默认即可，温度会控制模型的生成方向，高温度可以让模型更具创意但可能会胡言乱语，低温度则相反。

5. 开始对话。

## 模式切换

项目支持类似其他友商项目的改写、重说、编辑后重发等对话增强功能，改写功能现已优化为下述模式切换功能。

| 模式 | 行为 |
| --- | --- |
| 手动 | 用户以智能体身份完成回答。手动作答不发起接口请求，适用于预算有限或对回答控制欲较强的用户。 |
| 辅助 | 用户为智能体确定回答方向和温度参数后由模型回答。辅助模式下模型的回答较为可控，适用于对回答有期望的用户。 |
| 自动 | 模型自主根据预设温度、已有上下文以及人设信息自主作答。本模式适用于对回答要求不高的用户。 |

角色重说功能已支持“换参数重跑”，用户可以修改模型接口和（或）温度参数后重新生成这条对话。

## 模型接口相关

可以在这里确认自己使用的模型接口规范。

- OpenAI 兼容：Base URL 如 https://api.openai.com/v1，端点 /chat/completions

- Anthropic：Base URL 如 https://api.anthropic.com，端点 /v1/messages

## 数据和隐私相关

- 对话与配置默认只存在本地
- API Key 不允许备份
- 请求直接发往你配置的服务商，不经过任何中转
- 配置文件支持通过口令加密的备份功能导入导出，同时支持CSV 用量导出与单会话 Markdown 导出。

## 从源码运行
React Native + Expo SDK 58 + TypeScript + NativeWind，Node.js 24 + pnpm 11。

``` bash
pnpm install
pnpm start           # 或 pnpm web
pnpm ci              # lint / 类型 / 单测 / 格式 / 配置校验
pnpm e2e             # 构建 Web 后端到端测试
```

使用 ```pnpm run export:web``` 输出静态产物到 ```dist/```

构建可独立安装的 Android Release 包：

``` bash
pnpm run build:release
```

输出 `release/Saccharin-release-arm64-v8a.apk` 和 `release/Saccharin-release-universal.apk`。两包使用 debug 密钥签名以便本地安装更新，实际为不可调试的 Release 构建，内置生产 JS，不含开发菜单或调试器。不要将此测试签名用于应用商店发布。

如需带开发工具的独立 debug 测试包（内置 JS，不依赖 Metro）：

``` bash
pnpm run build:debug
```

产物为 `release/Saccharin-debug-arm64-v8a.apk` 与 `release/Saccharin-debug-universal.apk`，均使用 debug 签名。
新包名为 `cn.yamakiri.saccharin`，与旧包可以并存。换包前请在旧版导出备份，新版导入后重新填写 API Key。

测试包可在「设置 → 关于」或渲染错误页打开 React Native 开发菜单，无需启动 Metro。
要在电脑上打开 React Native DevTools，请运行 `pnpm start`；USB 真机可用 `adb reverse tcp:8081 tcp:8081` 连接 Metro，然后点击「打开 React Native 调试器」。通过局域网或模拟器连接时，如果 Android 提示「附近的设备」，需允许本地网络访问；拒绝后仍可离线使用应用和开发菜单。

Windows 下 pnpm 深路径会触到 260 字符上限，脚本会自动复制到短路径、用 hoisted 依赖布局构建。
构建结束（无论成功失败）会自动执行 `gradlew --stop` 结束 Gradle daemon，避免常驻构建进程占用内存。

## 许可

MIT License
