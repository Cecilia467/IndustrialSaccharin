import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Check, Eye, EyeOff, FlaskConical, Trash2, TriangleAlert, Zap } from '@/components/icons';

import { createId } from '@/core/ids';
import type { ProviderConfig, ProviderKind } from '@/core/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Slider } from '@/components/ui/slider';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { KeyboardAvoider } from '@/components/keyboard-avoider';
import { ScreenHeader } from '@/components/screen-header';
import { useT } from '@/i18n';
import { testProvider } from '@/services/llm';
import { looksLikeApiKey, readApiKey, sanitizeApiKey } from '@/services/vault';
import { useAppStore } from '@/state/useAppStore';
import type { RootStackParamList } from '@/app/navigation';
import { useTheme } from '@/theme/useTheme';

type Props = NativeStackScreenProps<RootStackParamList, 'ProviderEditor'>;

type TestState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'ok'; message: string }
  | { status: 'error'; message: string };

/** 校验失败的原因码；文案在渲染层用 t() 翻译，避免拿中文做逻辑判断 */
type Invalid = 'baseUrl' | 'scheme' | 'model' | 'key' | 'keyFormat';

export function ProviderEditorScreen({ route, navigation }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const providerId = route.params?.providerId;

  const providers = useAppStore((s) => s.providers);
  const addProvider = useAppStore((s) => s.addProvider);
  const updateProvider = useAppStore((s) => s.updateProvider);
  const removeProvider = useAppStore((s) => s.removeProvider);

  const editing = useMemo(() => providers.find((p) => p.id === providerId), [providers, providerId]);

  const [kind, setKind] = useState<ProviderKind>(editing?.kind ?? 'openai');
  const [label, setLabel] = useState(editing?.label ?? '');
  const [baseUrl, setBaseUrl] = useState(editing?.baseUrl ?? '');
  const [model, setModel] = useState(editing?.model ?? '');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [temperature, setTemperature] = useState(editing?.temperature ?? 0.8);
  const [maxTokens, setMaxTokens] = useState(String(editing?.maxTokens ?? 2048));
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [error, setError] = useState<Invalid | null>(null);
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  const [confirmDelete, setConfirmDelete] = useState(false);

  const buildConfig = (): ProviderConfig => {
    const now = Date.now();
    return {
      id: editing?.id ?? createId('prov'),
      kind,
      label: label.trim() || (kind === 'anthropic' ? 'Anthropic' : 'OpenAI'),
      baseUrl: baseUrl.trim().replace(/\/+$/, ''),
      model: model.trim(),
      temperature: Math.min(kind === 'anthropic' ? 1 : 2, temperature),
      maxTokens: Math.max(128, Number.parseInt(maxTokens, 10) || 2048),
      hasKey: Boolean(apiKey.trim()) || Boolean(editing?.hasKey),
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    };
  };

  const validate = (): Invalid | null => {
    if (!baseUrl.trim()) return 'baseUrl';
    if (!/^https?:\/\//i.test(baseUrl.trim())) return 'scheme';
    if (!model.trim()) return 'model';
    if (!editing && !apiKey.trim()) return 'key';
    if (apiKey.trim() && !looksLikeApiKey(apiKey)) return 'keyFormat';
    return null;
  };

  const save = async () => {
    const invalid = validate();
    if (invalid) {
      setError(invalid);
      return;
    }
    const config = buildConfig();
    if (editing) {
      await updateProvider(editing.id, config, apiKey.trim() ? sanitizeApiKey(apiKey) : undefined);
    } else {
      await addProvider(config, sanitizeApiKey(apiKey));
    }
    navigation.goBack();
  };

  const runTest = async () => {
    const invalid = validate();
    // 编辑既有接口时，Key 已经存在钥匙串里，允许留空直接测试
    if (invalid && !(invalid === 'key' && editing?.hasKey)) {
      setError(invalid);
      return;
    }
    setError(null);
    setTest({ status: 'running' });

    const config = buildConfig();
    const key = apiKey.trim() ? sanitizeApiKey(apiKey) : ((await readApiKey(config.id)) ?? '');
    if (!key) {
      setTest({ status: 'error', message: t('provider.error.noUsableKey') });
      return;
    }
    try {
      const result = await testProvider(config, key);
      setTest({ status: 'ok', message: t('provider.testOk', { sample: result.sample }) });
    } catch (caught) {
      setTest({
        status: 'error',
        message: caught instanceof Error ? caught.message : t('provider.error.testFailed'),
      });
    }
  };

  return (
    <Screen edges={['top']}>
      <ScreenHeader
        title={editing ? t('provider.edit') : t('provider.add')}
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
        >
          {error ? (
            <View className="flex-row items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2">
              <Icon icon={TriangleAlert} size={14} tone="destructive" />
              <Text variant="small" className="flex-1 text-destructive">
                {t(`provider.error.${error}`)}
              </Text>
            </View>
          ) : null}

          <View className="gap-3 rounded-lg border border-border bg-card p-4">
            <Field label={t('provider.protocol')}>
              <Segmented<ProviderKind>
                options={[
                  { value: 'openai', label: t('provider.protocolOpenAI') },
                  { value: 'anthropic', label: t('provider.protocolAnthropic') },
                ]}
                value={kind}
                onChange={(value) => {
                  setKind(value);
                  setTest({ status: 'idle' });
                }}
              />
              <Text variant="caption">
                {kind === 'anthropic'
                  ? t('provider.protocolHint.anthropic')
                  : t('provider.protocolHint.openai')}
              </Text>
            </Field>

            <Field label={t('provider.label')}>
              <Input value={label} onChangeText={setLabel} maxLength={30} testID="provider-label" />
            </Field>

            <Field label={t('provider.baseUrl')}>
              <Input
                value={baseUrl}
                onChangeText={setBaseUrl}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                testID="provider-base-url"
              />
              <Text variant="caption">{t('provider.baseUrlHint')}</Text>
            </Field>

            <Field
              label={t('provider.apiKey')}
              action={
                <Pressable
                  onPress={() => setShowKey((value) => !value)}
                  className="flex-row items-center gap-1"
                >
                  <Icon icon={showKey ? EyeOff : Eye} size={12} tone="muted" />
                  <Text variant="caption">{showKey ? t('provider.hide') : t('provider.show')}</Text>
                </Pressable>
              }
            >
              <Input
                value={apiKey}
                onChangeText={setApiKey}
                placeholder={editing?.hasKey ? t('provider.apiKeyPlaceholderSaved') : undefined}
                testID="provider-key"
                secureTextEntry={!showKey}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text variant="caption">
                {editing?.hasKey ? t('provider.apiKeyHintSaved') : t('provider.apiKeyHintNew')}
              </Text>
            </Field>

            <Field label={t('provider.model')}>
              <Input
                value={model}
                onChangeText={setModel}
                autoCapitalize="none"
                autoCorrect={false}
                testID="provider-model"
              />
              {/bigmodel\.(cn|io)|zhipu/i.test(baseUrl) || /glm-.*flash/i.test(model) ? (
                <Text variant="caption">{t('provider.glmFreeHint')}</Text>
              ) : null}
            </Field>
          </View>

          <View className="gap-3 rounded-lg border border-border bg-card p-4">
            <Pressable
              className="flex-row items-center justify-between"
              onPress={() => setShowAdvanced((value) => !value)}
            >
              <View>
                <Text variant="label">{t('provider.advanced')}</Text>
                <Text variant="caption">{t('provider.advancedDesc')}</Text>
              </View>
              <Badge variant="outline">{showAdvanced ? t('provider.collapse') : t('provider.expand')}</Badge>
            </Pressable>

            {showAdvanced ? (
              <>
                <Field label={t('provider.temperature', { value: temperature.toFixed(2) })}>
                  <Slider
                    value={temperature}
                    min={0}
                    max={kind === 'anthropic' ? 1 : 2}
                    step={0.05}
                    onChange={setTemperature}
                    accessibilityLabel={t('provider.temperature', { value: temperature.toFixed(2) })}
                  />
                  <View className="flex-row justify-between">
                    <Text variant="caption">{t('provider.steady')}</Text>
                    <Text variant="caption">{t('provider.wild')}</Text>
                  </View>
                </Field>

                <Field label={t('provider.maxTokens')}>
                  <Input
                    value={maxTokens}
                    onChangeText={setMaxTokens}
                    keyboardType="number-pad"
                    testID="provider-max-tokens"
                  />
                </Field>
              </>
            ) : null}
          </View>

          <View className="gap-2">
            <Button variant="outline" onPress={runTest} loading={test.status === 'running'}>
              <Icon icon={FlaskConical} size={14} />
              <Text>{test.status === 'running' ? t('provider.testing') : t('provider.test')}</Text>
            </Button>

            {test.status === 'ok' ? (
              <View className="flex-row items-start gap-2 rounded-md border border-primary/30 bg-primary-soft px-3 py-2">
                <Icon icon={Zap} size={14} tone="primary" />
                <Text variant="caption" className="flex-1 text-foreground">
                  {test.message}
                </Text>
              </View>
            ) : null}

            {test.status === 'error' ? (
              <View className="flex-row items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2">
                <Icon icon={TriangleAlert} size={14} tone="destructive" />
                <Text variant="caption" className="flex-1 text-destructive">
                  {test.message}
                </Text>
              </View>
            ) : null}

            <Text variant="caption" className="text-center">
              {t('provider.testFootnote')}
            </Text>
          </View>

          {editing ? (
            <Button variant="ghost" onPress={() => setConfirmDelete(true)}>
              <Icon icon={Trash2} size={14} tone="destructive" />
              <Text className="text-destructive">{t('provider.delete')}</Text>
            </Button>
          ) : null}
        </ScrollView>
      </KeyboardAvoider>

      <Dialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t('provider.deleteTitle')}
        description={t('provider.deleteDesc')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setConfirmDelete(false)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onPress={async () => {
                if (editing) await removeProvider(editing.id);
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
