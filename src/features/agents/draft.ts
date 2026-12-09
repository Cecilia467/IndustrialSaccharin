import type { Agent, DriveMode, Initiative, ReplyLength } from '@/core/types';

export interface AgentDraft {
  name: string;
  gender: Agent['gender'];
  tagline: string;
  persona: string;
  greeting: string;
  temperature: number;
  defaultMode: DriveMode;
  addressing?: string;
  relationship?: string;
  verbalTics?: string;
  voiceExample?: string;
  scene?: string;
  boundaries?: string;
  replyLength?: ReplyLength;
  initiative?: Initiative;
  examples?: Array<{ user: string; assistant: string }>;
  memories?: string[];
  avatarImage?: string;
  providerId?: string;
}

export const EMPTY_DRAFT: AgentDraft = {
  name: '',
  gender: 'female',
  tagline: '',
  persona: '',
  greeting: '',
  temperature: 0.8,
  defaultMode: 'auto',
  addressing: '',
  relationship: '',
  verbalTics: '',
  voiceExample: '',
  scene: '',
  boundaries: '',
  replyLength: 'medium',
  initiative: 'medium',
  examples: [],
  memories: [],
  avatarImage: undefined,
  providerId: undefined,
};
