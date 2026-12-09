import { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { parseMarkdown, type InlineSpan } from '@/core/markdown';
import { Check, Copy } from '@/components/icons';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useT } from '@/i18n';

const MAX_RENDER_LENGTH = 20_000;

function Spans({ spans }: { spans: InlineSpan[] }) {
  return (
    <>
      {spans.map((span, index) => {
        const key = `${index}-${span.type}`;
        if (span.type === 'bold') {
          return (
            <Text key={key} className="font-semibold">
              {span.text}
            </Text>
          );
        }
        if (span.type === 'italic') {
          return (
            <Text key={key} style={{ fontStyle: 'italic' }}>
              {span.text}
            </Text>
          );
        }
        if (span.type === 'code') {
          return (
            <Text key={key} className="rounded-xs bg-secondary px-1 font-mono text-[13px] text-foreground">
              {span.text}
            </Text>
          );
        }
        if (span.type === 'link') {
          return (
            <Text
              key={key}
              accessibilityRole="link"
              className="text-primary underline"
              onPress={() => {
                void Linking.openURL(span.href).catch(() => undefined);
              }}
            >
              {span.text}
            </Text>
          );
        }
        return <Text key={key}>{span.text}</Text>;
      })}
    </>
  );
}

function CodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);
  const t = useT();

  return (
    <View className="overflow-hidden rounded-sm border border-border bg-secondary">
      <View className="flex-row items-center justify-between border-b border-border px-2 py-1">
        <Text variant="caption">{language || t('markdown.codeFallback')}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('markdown.copyCode')}
          hitSlop={6}
          onPress={async () => {
            await Clipboard.setStringAsync(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
          className="flex-row items-center gap-1 rounded-xs px-1.5 py-0.5 active:bg-card"
        >
          <Icon icon={copied ? Check : Copy} size={11} tone="muted" />
          <Text className="text-2xs text-muted-foreground">
            {copied ? t('common.copied') : t('common.copy')}
          </Text>
        </Pressable>
      </View>
      <Text className="px-2.5 py-2 font-mono text-[13px] leading-5 text-foreground">{code}</Text>
    </View>
  );
}

/**
 * 聊天里的 Markdown 渲染。
 * 只渲染模型输出，用户自己输入的内容保持纯文本；超长内容直接降级为纯文本，避免解析卡顿。
 */
export function MarkdownMessage({
  content,
  showCursor,
  fontScale = 1,
}: {
  content: string;
  showCursor?: boolean;
  fontScale?: number;
}) {
  const blocks = useMemo(
    () => (content.length > MAX_RENDER_LENGTH ? null : parseMarkdown(content)),
    [content],
  );

  const bodyStyle = fontScale === 1 ? undefined : { fontSize: 15 * fontScale, lineHeight: 22 * fontScale };

  if (!blocks) {
    return (
      <Text style={bodyStyle} className="text-[15px] leading-[22px] text-card-foreground">
        {content}
      </Text>
    );
  }

  return (
    <View className="gap-2">
      {blocks.map((block, index) => {
        const key = `${index}-${block.type}`;

        if (block.type === 'code') {
          return <CodeBlock key={key} code={block.code} language={block.language} />;
        }

        if (block.type === 'heading') {
          const size = block.level <= 2 ? 'text-lg' : 'text-base';
          return (
            <Text key={key} className={`${size} font-semibold text-card-foreground`}>
              <Spans spans={block.spans} />
            </Text>
          );
        }

        if (block.type === 'list') {
          return (
            <View key={key} className="gap-1">
              {block.items.map((item, itemIndex) => (
                <View key={`${key}-${itemIndex}`} className="flex-row gap-2">
                  <Text style={bodyStyle} className="text-[15px] leading-[22px] text-muted-foreground">
                    {block.ordered ? `${itemIndex + 1}.` : '•'}
                  </Text>
                  <Text style={bodyStyle} className="flex-1 text-[15px] leading-[22px] text-card-foreground">
                    <Spans spans={item} />
                  </Text>
                </View>
              ))}
            </View>
          );
        }

        if (block.type === 'quote') {
          return (
            <View key={key} className="border-l-2 border-border pl-2.5">
              <Text style={bodyStyle} className="text-[15px] leading-[22px] text-muted-foreground">
                <Spans spans={block.spans} />
              </Text>
            </View>
          );
        }

        return (
          <Text key={key} style={bodyStyle} className="text-[15px] leading-[22px] text-card-foreground">
            <Spans spans={block.spans} />
          </Text>
        );
      })}

      {showCursor ? <Text className="text-primary">▍</Text> : null}
    </View>
  );
}
