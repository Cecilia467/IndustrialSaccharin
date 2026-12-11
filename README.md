# 工业糖精 · Industrial Saccharin

专注聊天互动的客户端：创建智能体、接入自己的模型接口，按自己的节奏推进对话。

## 关于这个项目

该项目本质是AI Slop，我不建议你化身肉编器直接阅读项目代码，以免你不小心吃到屎

区别于某些装货，我们负责任地披露项目的主要代码使用以下模型生成：

- gpt-6.1-sol
- DeepSeek-v4.1-flash-1017

你可以自行携带你的Agent加入这个大模型竞技场，但如果你使用纯AI发布Issue和Pull Request，那我会[文明用语]

## 快速开始

1. 用 [Releases](https://github.com/Cecilia467/IndustrialSaccharin/releases) 里的安装包，或按下文「从源码运行」自行构建。
2. 「智能体」里新建角色，填名字和人设即可开始；可选头像、开场白、语气示例与记忆卡。
3. 接模型：「设置 → 模型接口」填 Base URL、模型名与 API Key，点「测试连接」。
4. 「开始对话」。没有接口也能先玩手动模式。

## 三种模式

| 模式 | 行为 |
| --- | --- |
| **手动** | 你以角色口吻代笔，不消耗 token；也可把这一轮交给模型。 |
| **辅助** | 你给一句方向和本轮温度，由模型生成。 |
| **自动** | 模型按人设与上下文直接回复，可流式阅读、随时停止。 |

长按消息可复制或删除，编辑重发、重新生成、换参数重跑都在消息菜单里。

## 模型接口

- OpenAI 兼容：Base URL 如 `https://api.openai.com/v1`，端点 `/chat/completions`
- Anthropic：`https://api.anthropic.com`，端点 `/v1/messages`

接口可绑定到智能体，也可在单段对话里临时切换；Web 版直连需要接口允许跨域。

## 数据

对话、人设、用量与接口配置默认只存在本机，API Key 不进备份；请求直接发往你配置的服务商。支持普通 / 口令加密的备份导入导出、CSV 用量导出、单会话 Markdown 导出。

## 从源码运行

React Native + Expo SDK 58 + TypeScript + NativeWind，Node.js 24；包管理器统一为 **pnpm 11**（npm 锁文件已移除并忽略）。

```bash
pnpm install        # 首次安装依赖；CI 使用 --frozen-lockfile
pnpm start          # 或 pnpm web
pnpm ci             # lint / 类型 / 单测 / 格式 / 配置校验
pnpm e2e            # 构建 Web 后端到端测试（本地假模型 + Edge）
```

本机没有 pnpm 时先执行 `npm i -g pnpm@11` 或 `corepack enable`；请勿再生成/提交 `package-lock.json`。

`pnpm run export:web` 输出静态产物到 `dist/`；Android Release 构建走 `scripts/patch-android-*.mjs`。架构、设计规范与变更记录仅在本地维护（`docs/`、`CHANGELOG.md`），不纳入版本库。

## 许可

[MIT License](LICENSE)
