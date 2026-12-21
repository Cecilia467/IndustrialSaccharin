import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Check, Copy, Eye, ImagePlus, Plus, Trash2, X } from '@/components/icons';
import { ScrollView } from '@/components/ui/scroll';

import { DRIVE_MODES, GENDERS, driveModeMeta, genderMeta } from '@/core/mode';
import { createId } from '@/core/ids';
import { buildSystemPrompt } from '@/core/prompt';
import type { Agent, DriveMode, Gender, Initiative, ReplyLength } from '@/core/types';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { Screen } from '@/components/screen';
import { KeyboardAvoider } from '@/components/keyboard-avoider';
import { ScreenHeader } from '@/components/screen-header';
import { EMPTY_DRAFT, type AgentDraft } from '@/features/agents/draft';
import { pickAvatarImage } from '@/features/agents/pickAvatar';
import { useAppStore } from '@/state/useAppStore';
import { useT } from '@/i18n';
import type { RootStackParamList } from '@/app/navigation';
import { useTheme } from '@/theme/useTheme';

type Props = NativeStackScreenProps<RootStackParamList, 'AgentEditor'>;

type EditorDraft = Omit<AgentDraft, 'examples'> & {
  examples: Array<{ rowId: string; user: string; assistant: string }>;
};

export function AgentEditorScreen({ route, navigation }: Props) {
  const { colors } = useTheme();
  const agentId = route.params?.agentId;

  const agents = useAppStore((s) => s.agents);
  const providers = useAppStore((s) => s.providers);
  const createAgent = useAppStore((s) => s.createAgent);
  const updateAgent = useAppStore((s) => s.updateAgent);
  const removeAgent = useAppStore((s) => s.removeAgent);
  const duplicateAgent = useAppStore((s) => s.duplicateAgent);
  const t = useT();
  const canDebug = useAppStore((s) => s.features.personaDebugger);
  const richPersona = useAppStore((s) => s.features.richPersona);
  const canUploadAvatar = useAppStore((s) => s.features.avatarUpload);
  const defaultAgentMode = useAppStore((state) => state.defaultAgentMode);
  const defaultReplyLength = useAppStore((state) => state.defaultReplyLength);

  const editing = useMemo(() => agents.find((a) => a.id === agentId), [agents, agentId]);

  const [draft, setDraft] = useState<EditorDraft>(() =>
    editing
      ? {
          name: editing.name,
          gender: editing.gender,
          tagline: editing.tagline,
          persona: editing.persona,
          greeting: editing.greeting,
          temperature: editing.temperature,
          defaultMode: editing.defaultMode,
          addressing: editing.addressing,
          relationship: editing.relationship,
          verbalTics: editing.verbalTics,
          voiceExample: editing.voiceExample,
          scene: editing.scene,
          boundaries: editing.boundaries,
          replyLength: editing.replyLength,
          initiative: editing.initiative,
          examples: (editing.examples ?? []).map((row) => ({ ...row, rowId: createId('example') })),
          memories: editing.memories ?? [],
          avatarImage: editing.avatarImage,
          providerId: editing.providerId,
        }
      : {
          ...EMPTY_DRAFT,
          examples: [],
          defaultMode: defaultAgentMode,
          replyLength: defaultReplyLength,
        },
  );
  const promptConfig = useAppStore((state) => state.promptConfig);
  const [promptCopied, setPromptCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const promptPreview = useMemo(
    () =>
      buildSystemPrompt(
        {
          ...draft,
          name: draft.name.trim() || t('agent.preview.noName'),
          persona: draft.persona,
          tagline: draft.tagline,
          greeting: draft.greeting,
          gender: draft.gender,
        },
        { mode: draft.defaultMode, config: promptConfig },
      ),
    [draft, promptConfig, t],
  );

  const patch = <K extends keyof EditorDraft>(key: K, value: EditorDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  // 原生输入事件可能在删除行后才到达，不能按已变化的数组下标写入另一行。
  const editExample = (rowId: string, field: 'user' | 'assistant', value: string) => {
    setDraft((current) => ({
      ...current,
      examples: current.examples.map((row) => (row.rowId === rowId ? { ...row, [field]: value } : row)),
    }));
    setError(null);
  };

  const save = () => {
    const name = draft.name.trim();
    if (!name) {
      setError(t('agent.error.name'));
      return;
    }
    if (!draft.persona.trim()) {
      setError(t('agent.error.persona'));
      return;
    }

    const examples = draft.examples.map(({ user, assistant }) => ({ user, assistant }));
    if (editing) {
      updateAgent(editing.id, {
        name,
        gender: draft.gender,
        tagline: draft.tagline.trim(),
        persona: draft.persona,
        greeting: draft.greeting,
        temperature: draft.temperature,
        defaultMode: draft.defaultMode,
        addressing: draft.addressing?.trim() || undefined,
        relationship: draft.relationship?.trim() || undefined,
        verbalTics: draft.verbalTics?.trim() || undefined,
        voiceExample: draft.voiceExample?.trim() || undefined,
        scene: draft.scene?.trim() || undefined,
        boundaries: draft.boundaries?.trim() || undefined,
        replyLength: draft.replyLength,
        initiative: draft.initiative,
        examples: examples.filter((item) => item.user.trim() && item.assistant.trim()),
        memories: (draft.memories ?? []).map((item) => item.trim()).filter(Boolean),
        avatarImage: draft.avatarImage,
        providerId: draft.providerId,
      });
    } else {
      createAgent({ ...draft, examples, name, tagline: draft.tagline.trim() });
    }
    navigation.goBack();
  };

  return (
    <Screen>
      <ScreenHeader
        title={editing ? t('agent.edit') : t('agent.new')}
        onBack={() => navigation.goBack()}
        right={
          <Button size="sm" onPress={save}>
            <Icon icon={Check} size={14} color={colors['primary-foreground']} />
            <Text className="text-sm font-semibold text-primary-foreground">{t('common.save')}</Text>
          </Button>
        }
      />

      <KeyboardAvoider>
        <ScrollView
          className="flex-1"
          contentContainerClassName="p-4 gap-4 pb-24"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {/* 预览 */}
          <View className="flex-row items-center gap-3 rounded-lg border border-border bg-card p-4">
            <Avatar name={draft.name} imageUri={draft.avatarImage} size="xl" />
            <View className="flex-1 gap-1">
              <Text variant="h3" numberOfLines={1}>
                {draft.name.trim() || t('agent.preview.noName')}
              </Text>
              <Text variant="muted" numberOfLines={2}>
                {draft.tagline.trim() || t('agent.preview.noTagline')}
              </Text>
              <View className="flex-row items-center gap-1.5">
                <Badge variant="outline">{genderMeta(draft.gender).label}</Badge>
                <Badge variant="soft">{driveModeMeta(draft.defaultMode).short}</Badge>
                <Text variant="caption">
                  {t('agent.preview.temperature', { value: draft.temperature.toFixed(2) })}
                </Text>
              </View>
            </View>
          </View>

          {error ? (
            <View className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2">
              <Text variant="small" className="text-destructive">
                {error}
              </Text>
            </View>
          ) : null}

          {/* 外观 */}
          <Section title={t('agent.section.identity')}>
            <Field label={t('agent.name')}>
              <Input
                value={draft.name}
                onChangeText={(value) => patch('name', value)}
                maxLength={20}
                testID="agent-name"
              />
            </Field>

            <Field label={t('agent.gender')}>
              <Segmented<Gender>
                options={GENDERS.map((g) => ({ value: g.value, label: g.label }))}
                value={draft.gender}
                onChange={(value) => patch('gender', value)}
              />
            </Field>

            <Field label={t('agent.avatar')}>
              <View className="flex-row items-center gap-3">
                <Avatar name={draft.name} imageUri={draft.avatarImage} size="lg" />
                <View className="flex-1 gap-1">
                  <Text variant="caption">
                    {draft.avatarImage ? t('agent.customImage') : t('agent.defaultAvatarHint')}
                  </Text>
                  {canUploadAvatar ? (
                    <View className="flex-row gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onPress={async () => {
                          try {
                            const uri = await pickAvatarImage();
                            if (uri) patch('avatarImage', uri);
                          } catch (caught) {
                            setError(caught instanceof Error ? caught.message : t('agent.error.pickImage'));
                          }
                        }}
                      >
                        <Icon icon={ImagePlus} size={13} />
                        <Text className="text-sm">{t('agent.upload')}</Text>
                      </Button>
                      {draft.avatarImage ? (
                        <Button variant="ghost" size="sm" onPress={() => patch('avatarImage', undefined)}>
                          <Icon icon={X} size={13} tone="muted" />
                          <Text className="text-sm text-muted-foreground">{t('agent.remove')}</Text>
                        </Button>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </View>
            </Field>
          </Section>

          {/* 人设 */}
          <Section title={t('agent.section.persona')}>
            <Field label={t('agent.tagline')}>
              <Input
                value={draft.tagline}
                onChangeText={(value) => patch('tagline', value)}
                maxLength={40}
                testID="agent-tagline"
              />
            </Field>

            <Field label={t('agent.persona')}>
              <Textarea
                value={draft.persona}
                onChangeText={(value) => patch('persona', value)}
                placeholder={t('agent.personaPlaceholder')}
                minHeight={160}
                maxLength={4000}
                counter={`${draft.persona.length} / 4000`}
                testID="agent-persona"
              />
              <Text variant="caption">{t('agent.personaHint')}</Text>
            </Field>

            <Field label={t('agent.greeting')}>
              <Textarea
                value={draft.greeting}
                onChangeText={(value) => patch('greeting', value)}
                placeholder={t('agent.greetingPlaceholder')}
                minHeight={72}
                maxLength={200}
                counter={`${draft.greeting.length} / 200`}
                testID="agent-greeting"
              />
            </Field>
          </Section>

          {/* 角色细节（进阶字段，可在设置 → 功能里关掉） */}
          {richPersona ? (
            <Section title={t('agent.section.details')}>
              <Field label={t('agent.addressing')}>
                <Input
                  value={draft.addressing ?? ''}
                  onChangeText={(value) => patch('addressing', value)}
                  maxLength={20}
                  testID="agent-addressing"
                />
                <Text variant="caption">{t('agent.addressingHint')}</Text>
              </Field>

              <Field label={t('agent.relationship')}>
                <Input
                  value={draft.relationship ?? ''}
                  onChangeText={(value) => patch('relationship', value)}
                  maxLength={60}
                  testID="agent-relationship"
                />
              </Field>

              <Field label={t('agent.scene')}>
                <Input
                  value={draft.scene ?? ''}
                  onChangeText={(value) => patch('scene', value)}
                  maxLength={80}
                  testID="agent-scene"
                />
              </Field>

              <Field label={t('agent.tics')}>
                <Input
                  value={draft.verbalTics ?? ''}
                  onChangeText={(value) => patch('verbalTics', value)}
                  maxLength={120}
                  testID="agent-tics"
                />
              </Field>

              <Field label={t('agent.boundaries')}>
                <Textarea
                  value={draft.boundaries ?? ''}
                  onChangeText={(value) => patch('boundaries', value)}
                  minHeight={64}
                  maxLength={500}
                  testID="agent-boundaries"
                />
              </Field>

              <Field label={t('agent.voice')}>
                <Textarea
                  value={draft.voiceExample ?? ''}
                  onChangeText={(value) => patch('voiceExample', value)}
                  minHeight={72}
                  maxLength={800}
                  testID="agent-voice"
                />
                <Text variant="caption">{t('agent.voiceHint')}</Text>
              </Field>

              <Field label={t('agent.examples')}>
                <View className="gap-2">
                  {draft.examples.map((item, index) => (
                    <View key={item.rowId} className="gap-1.5 rounded-md border border-border bg-card p-2">
                      <View className="flex-row items-center justify-between">
                        <Text variant="caption">{t('agent.exampleIndex', { index: index + 1 })}</Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('agent.removeExampleA11y', { index: index + 1 })}
                          onPress={() =>
                            patch(
                              'examples',
                              draft.examples.filter((row) => row.rowId !== item.rowId),
                            )
                          }
                        >
                          <Text variant="caption" className="text-destructive">
                            {t('common.delete')}
                          </Text>
                        </Pressable>
                      </View>
                      <Input
                        value={item.user}
                        onChangeText={(value) => editExample(item.rowId, 'user', value)}
                        placeholder={t('agent.exampleUser')}
                        maxLength={120}
                      />
                      <Input
                        value={item.assistant}
                        onChangeText={(value) => editExample(item.rowId, 'assistant', value)}
                        placeholder={t('agent.exampleAssistant')}
                        maxLength={120}
                      />
                    </View>
                  ))}
                  {draft.examples.length < 3 ? (
                    <Button
                      variant="outline"
                      size="sm"
                      testID="agent-add-example"
                      onPress={() =>
                        patch('examples', [
                          ...draft.examples,
                          { rowId: createId('example'), user: '', assistant: '' },
                        ])
                      }
                    >
                      <Icon icon={Plus} size={13} />
                      <Text>{t('agent.addExample')}</Text>
                    </Button>
                  ) : null}
                  <Text variant="caption">{t('agent.examplesHint')}</Text>
                </View>
              </Field>

              <Field label={t('agent.memories')}>
                <Textarea
                  value={(draft.memories ?? []).join('\n')}
                  onChangeText={(value) => patch('memories', value.split('\n'))}
                  minHeight={80}
                  maxLength={600}
                  testID="agent-memories"
                  placeholder={t('agent.memoriesPlaceholder')}
                />
                <Text variant="caption">{t('agent.memoriesHint')}</Text>
              </Field>

              <Field label={t('agent.replyLength')}>
                <Segmented<ReplyLength>
                  options={[
                    { value: 'short', label: t('common.short') },
                    { value: 'medium', label: t('common.medium') },
                    { value: 'long', label: t('common.long') },
                  ]}
                  value={draft.replyLength ?? 'medium'}
                  onChange={(value) => patch('replyLength', value)}
                />
              </Field>

              <Field label={t('agent.initiative')}>
                <Segmented<Initiative>
                  options={[
                    { value: 'low', label: t('agent.initiative.low') },
                    { value: 'medium', label: t('agent.initiative.medium') },
                    { value: 'high', label: t('agent.initiative.high') },
                  ]}
                  value={draft.initiative ?? 'medium'}
                  onChange={(value) => patch('initiative', value)}
                />
              </Field>
            </Section>
          ) : null}

          {/* 行为 */}
          <Section title={t('agent.section.mode')}>
            <View className="gap-2">
              {DRIVE_MODES.map((mode) => {
                const active = mode.value === draft.defaultMode;
                return (
                  <Pressable
                    key={mode.value}
                    onPress={() => patch('defaultMode', mode.value as DriveMode)}
                    className={
                      active
                        ? 'rounded-md border border-primary bg-primary-soft p-3'
                        : 'rounded-md border border-border bg-card p-3 active:bg-secondary/60'
                    }
                  >
                    <View className="flex-row items-center gap-2">
                      <Text variant="label">{mode.label}</Text>
                      <Text variant="caption" numberOfLines={1} className="shrink">
                        {mode.tagline}
                      </Text>
                    </View>
                    <Text variant="caption" className="mt-1">
                      {mode.description}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Field label={t('agent.baseTemperature', { value: draft.temperature.toFixed(2) })}>
              <Slider
                value={draft.temperature}
                min={0}
                max={1.5}
                step={0.05}
                onChange={(value) => patch('temperature', value)}
                accessibilityLabel={t('agent.temperature')}
              />
              <View className="flex-row justify-between">
                <Text variant="caption">{t('agent.steady')}</Text>
                <Text variant="caption">{t('agent.wild')}</Text>
              </View>
            </Field>

            <Field label={t('agent.binding')}>
              <View className="gap-2">
                <Pressable
                  onPress={() => patch('providerId', undefined)}
                  className={
                    draft.providerId
                      ? 'rounded-md border border-border bg-card px-3 py-2 active:bg-secondary/60'
                      : 'rounded-md border border-primary bg-primary-soft px-3 py-2'
                  }
                >
                  <Text className="text-sm">{t('agent.followDefault')}</Text>
                  <Text variant="caption">{t('agent.followDefaultHint')}</Text>
                </Pressable>
                {providers.map((provider) => {
                  const active = draft.providerId === provider.id;
                  return (
                    <Pressable
                      key={provider.id}
                      onPress={() => patch('providerId', provider.id)}
                      className={
                        active
                          ? 'rounded-md border border-primary bg-primary-soft px-3 py-2'
                          : 'rounded-md border border-border bg-card px-3 py-2 active:bg-secondary/60'
                      }
                    >
                      <Text className="text-sm">{provider.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Field>
          </Section>

          <Section title={t('prompt.preview')}>
            {/* 说明文字占满剩余宽度、按钮不收缩：否则 RN 的 flexShrink 默认是 0，
                长文案会把「复制」按钮挤出布局（Web 默认 1，所以只在原生端暴露） */}
            <View className="flex-row items-center gap-2">
              <Text variant="caption" className="flex-1">
                {t('agent.promptPreviewHint')}
              </Text>
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0"
                accessibilityLabel={t('prompt.copyPreview')}
                onPress={async () => {
                  await Clipboard.setStringAsync(promptPreview);
                  setPromptCopied(true);
                  setTimeout(() => setPromptCopied(false), 1200);
                }}
              >
                <Icon icon={Copy} size={13} tone="muted" />
                <Text>{promptCopied ? t('common.copied') : t('common.copy')}</Text>
              </Button>
            </View>
            <View className="max-h-72 rounded-sm bg-secondary p-2">
              <ScrollView nestedScrollEnabled>
                <Text
                  selectable
                  className="font-mono text-[12px] leading-5 text-foreground"
                  testID="agent-prompt-preview"
                >
                  {promptPreview}
                </Text>
              </ScrollView>
            </View>
          </Section>

          <Separator />

          <View className="gap-2">
            {editing ? (
              <>
                <Button
                  variant="outline"
                  onPress={() => {
                    const id = duplicateAgent(editing.id);
                    if (id) navigation.replace('AgentEditor', { agentId: id });
                  }}
                >
                  <Icon icon={Copy} size={14} />
                  <Text>{t('agent.duplicate')}</Text>
                </Button>
                {canDebug ? (
                  <Button
                    variant="outline"
                    testID="open-persona-debugger"
                    onPress={() => navigation.navigate('PersonaDebugger', { agentId: editing.id })}
                  >
                    <Icon icon={Eye} size={14} />
                    <Text>{t('agent.debugger')}</Text>
                  </Button>
                ) : null}
                <Button variant="ghost" onPress={() => setConfirmDelete(true)}>
                  <Icon icon={Trash2} size={14} tone="destructive" />
                  <Text className="text-destructive">{t('agent.delete')}</Text>
                </Button>
              </>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoider>

      <Dialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t('agent.deleteTitle')}
        description={t('agent.deleteBody')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setConfirmDelete(false)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onPress={() => {
                if (editing) removeAgent(editing.id);
                setConfirmDelete(false);
                navigation.goBack();
              }}
            >
              <Text>{t('common.delete')}</Text>
            </Button>
          </>
        }
      />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3 rounded-lg border border-border bg-card p-4">
      <Text variant="h4">{title}</Text>
      {children}
    </View>
  );
}

function Field({
  label,
  action,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <View className="gap-1.5">
      <View className="flex-row items-center justify-between">
        <Text variant="label" className="text-muted-foreground">
          {label}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

export type { Agent };
