/**
 * Saccharin · 领域模型
 * 该文件不依赖 React / React Native，可被纯逻辑测试直接引入。
 */

/** 三种模式：手动（用户代笔）/ 辅助（导演提示）/ 自动（模型自主） */
export type DriveMode = 'manual' | 'assisted' | 'auto';

/** 协议族：OpenAI 兼容（含 DeepSeek、Kimi、Qwen 等）与 Anthropic */
export type ProviderKind = 'openai' | 'anthropic';

export type Role = 'system' | 'user' | 'assistant';

export type Gender = 'female' | 'male' | 'nonbinary' | 'unspecified';

export type MessageStatus = 'pending' | 'streaming' | 'done' | 'error';

export interface ProviderConfig {
  id: string;
  kind: ProviderKind;
  /** 展示名，例如「DeepSeek 官方」「本地 Ollama」 */
  label: string;
  /** 不含结尾斜杠；OpenAI 需带 /v1，Anthropic 可带或不带 */
  baseUrl: string;
  model: string;
  temperature: number;
  maxTokens: number;
  /** 是否已在该设备保存密钥（真实密钥不进入持久化状态树） */
  hasKey: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Agent {
  id: string;
  name: string;
  gender: Gender;
  /** 头像图片（本地 file:// 或 Web 的 data URI）；为空时用名字首字 */
  avatarImage?: string;
  /** 一句话标签，展示在列表与聊天头部 */
  tagline: string;
  /** 人设提示词 */
  persona: string;
  /** 开场白；为空则使用默认招呼 */
  greeting: string;
  temperature: number;
  defaultMode: DriveMode;
  /** 角色细节：称呼、关系、口癖、语气示例、场景、禁忌、篇幅与主动性 */
  addressing?: string;
  relationship?: string;
  verbalTics?: string;
  voiceExample?: string;
  scene?: string;
  boundaries?: string;
  replyLength?: ReplyLength;
  initiative?: Initiative;
  /** few-shot 示例对话：只用于模仿语气与节奏 */
  examples?: Array<{ user: string; assistant: string }>;
  /** 角色记忆卡：关于对方的小事实，逐条注入 */
  memories?: string[];
  /** 为空表示使用当前默认协议 */
  providerId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MessageMeta {
  mode: DriveMode;
  /** 辅助模式：用户给的方向 */
  direction?: string;
  temperature?: number;
  model?: string;
  providerId?: string;
  latencyMs?: number;
  /** 输入 + 输出 token 总数（若服务端返回 usage） */
  tokens?: number;
  /** 输入 token（缓存率分母） */
  inputTokens?: number;
  /** 命中前缀缓存的输入 token；用于展示缓存率 */
  cachedTokens?: number;
  /** 手动模式：这条 assistant 消息是用户自己代笔的 */
  authoredByUser?: boolean;
  /** 用户中途停止生成（内容为半截，非错误） */
  stopped?: boolean;
  /** 思考模型返回的推理过程（只用于展示，不回灌上下文） */
  reasoning?: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: Role;
  content: string;
  createdAt: number;
  status: MessageStatus;
  error?: string;
  meta?: MessageMeta;
  /** 随消息发送/收到的图片（data URI，压缩后）；目前一次最多一张 */
  images?: string[];
}

export interface Conversation {
  id: string;
  agentId: string;
  title: string;
  mode: DriveMode;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
  /** 上次打开该会话的时间；用于未读计数 */
  lastReadAt?: number;
  /** 会话级接口覆盖；为空则跟随智能体 / 默认接口 */
  providerId?: string;
}

/** 一次成功生成的用量流水，独立于会话存在 */
export interface UsageEntry {
  id: string;
  /** 发生时间（毫秒时间戳） */
  at: number;
  model: string;
  providerId?: string;
  conversationId?: string;
  inputTokens?: number;
  outputTokens?: number;
  /** 命中服务商前缀缓存的输入 token（按折扣价计费） */
  cachedTokens?: number;
  /** 输入 + 输出；服务端未返回 usage 时为 0 */
  tokens: number;
  latencyMs?: number;
}

/** 发送给协议适配层的统一请求体 */
export interface ChatRequest {
  system: string;
  messages: Array<{ role: Role; content: string; images?: string[] }>;
  temperature: number;
  maxTokens: number;
  stream: boolean;
  /** 思考开关（按协议适配成 reasoning_effort 或 thinking budget） */
  thinking?: { enabled: boolean; effort: 'low' | 'medium' | 'high' };
}

/** 回复篇幅偏好 */
export type ReplyLength = 'short' | 'medium' | 'long';
/** 主动程度：影响是否主动追问 / 推进话题 */
export type Initiative = 'low' | 'medium' | 'high';
