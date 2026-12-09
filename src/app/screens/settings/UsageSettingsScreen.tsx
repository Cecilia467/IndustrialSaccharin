import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Gauge } from '@/components/icons';

import { usageToCsv } from '@/core/csv';
import { estimateCostBuckets, formatUsd, resolvePrice } from '@/core/pricing';
import { formatCacheRate, formatTokens, summarizeUsage } from '@/core/usage';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { SettingRow } from '@/components/setting-row';
import { saveTextFile, timestampedName } from '@/services/backupFiles';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/useAppStore';
import type { RootStackParamList } from '@/app/navigation';
import { Group } from './settings-ui';

type Props = NativeStackScreenProps<RootStackParamList, 'SettingsUsage'>;

export function UsageSettingsScreen({ navigation }: Props) {
  const t = useT();
  const usageLog = useAppStore((s) => s.usageLog);
  const clearUsageLog = useAppStore((s) => s.clearUsageLog);
  const priceOverrides = useAppStore((s) => s.priceOverrides);
  const setPriceOverride = useAppStore((s) => s.setPriceOverride);
  const showCost = useAppStore((s) => s.features.usageCost);

  const [confirmClear, setConfirmClear] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, { input: string; output: string }>>({});

  const usage = useMemo(() => summarizeUsage(usageLog), [usageLog]);
  const costs = useMemo(() => estimateCostBuckets(usageLog, priceOverrides), [usageLog, priceOverrides]);

  return (
    <Screen>
      <ScreenHeader title={t('settings.page.usage')} onBack={() => navigation.goBack()} />
      <ScrollView className="flex-1" contentContainerClassName="pb-16">
        <Group title={t('settings.group.usage')}>
          <View className="mx-4 gap-3 rounded-md border border-border bg-card p-4">
            <View className="flex-row gap-2">
              {[
                { label: t('settings.usage.today'), bucket: usage.today, usd: costs.today.usd },
                { label: t('settings.usage.week'), bucket: usage.last7, usd: costs.last7.usd },
                { label: t('settings.usage.total'), bucket: usage.total, usd: costs.total.usd },
              ].map((item) => {
                // 空账本也显示 0%，避免「只显示 0 tok」看起来像漏了一行；
                // 有记录但服务端没回输入明细（旧账本）时仍不显示，避免误导
                const rate = item.bucket.messages === 0 ? '0%' : formatCacheRate(item.bucket.cacheRate);
                return (
                  <View key={item.label} className="flex-1 gap-1 rounded-sm bg-secondary px-2 py-2">
                    <Text variant="caption">{item.label}</Text>
                    <Text variant="label">{formatTokens(item.bucket.tokens)} tok</Text>
                    <Text variant="caption">
                      {t('settings.usage.replies', { count: item.bucket.messages })}
                    </Text>
                    {rate ? <Text variant="caption">{t('settings.usage.cacheRate', { rate })}</Text> : null}
                    {showCost ? (
                      <Text variant="caption" className="text-foreground">
                        ≈ {formatUsd(item.usd)}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>

            {usage.byModel.length === 0 ? (
              <Text variant="caption">{t('settings.usage.empty')}</Text>
            ) : (
              <View className="gap-1.5">
                {usage.cachedTokens > 0 ? (
                  <Text variant="caption">
                    {t('settings.usage.cached', { tokens: formatTokens(usage.cachedTokens) })}
                  </Text>
                ) : null}
                <View className="flex-row items-center gap-1.5">
                  <Icon icon={Gauge} size={12} tone="muted" />
                  <Text variant="caption">{t('settings.usage.byModel')}</Text>
                </View>
                {usage.byModel.slice(0, 5).map((item) => (
                  <View key={item.model} className="flex-row items-center justify-between">
                    <Text variant="small" numberOfLines={1} className="flex-1">
                      {item.model}
                    </Text>
                    <Text variant="caption">
                      {t('settings.usage.modelRow', {
                        tokens: formatTokens(item.tokens),
                        count: item.messages,
                      })}
                      {item.cacheRate != null
                        ? ` · ${t('settings.usage.cacheRate', { rate: formatCacheRate(item.cacheRate) ?? '' })}`
                        : ''}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <View className="gap-1">
              <Text variant="caption">{t('settings.usage.week')}</Text>
              <View className="h-16 flex-row items-end gap-1.5">
                {usage.days.map((day, index) => {
                  const max = Math.max(...usage.days.map((item) => item.tokens), 1);
                  const height = Math.max(3, Math.round((day.tokens / max) * 56));
                  const isToday = index === usage.days.length - 1;
                  return (
                    <View key={day.date} className="flex-1 items-center gap-1">
                      <View
                        style={{ height }}
                        className={
                          isToday
                            ? 'w-full rounded-sm bg-primary'
                            : day.tokens > 0
                              ? 'w-full rounded-sm bg-muted-foreground/50'
                              : 'w-full rounded-sm bg-border'
                        }
                      />
                      <Text variant="caption" className="text-[9px]">
                        {day.label.slice(3)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {showCost ? (
              <>
                <Pressable
                  testID="open-pricing"
                  accessibilityRole="button"
                  onPress={() => {
                    const models = [...new Set(usageLog.map((entry) => entry.model))].filter(Boolean);
                    const drafts: Record<string, { input: string; output: string }> = {};
                    for (const model of models) {
                      const price = priceOverrides[model] ?? resolvePrice(model);
                      drafts[model] = {
                        input: price ? String(price.input) : '',
                        output: price ? String(price.output) : '',
                      };
                    }
                    setPriceDrafts(drafts);
                    setPricingOpen(true);
                  }}
                  className="flex-row items-center justify-between rounded-sm border border-border px-2.5 py-2 active:bg-secondary"
                >
                  <Text variant="small">{t('settings.pricing')}</Text>
                  <Text variant="caption">{t('settings.usage.perMTok')}</Text>
                </Pressable>

                {costs.total.unpricedTokens > 0 ? (
                  <Text variant="caption">
                    {t('settings.usage.unpriced', { tokens: formatTokens(costs.total.unpricedTokens) })}
                  </Text>
                ) : null}
              </>
            ) : null}

            <Pressable
              testID="export-usage-csv"
              accessibilityRole="button"
              onPress={async () => {
                await saveTextFile(
                  timestampedName('industrial-saccharin-usage', 'csv'),
                  usageToCsv(usageLog),
                  'text/csv',
                );
              }}
              className="flex-row items-center justify-between rounded-sm border border-border px-2.5 py-2 active:bg-secondary"
            >
              <Text variant="small">{t('settings.exportCsv')}</Text>
              <Text variant="caption">{t('settings.usage.csvDesc')}</Text>
            </Pressable>

            <Text variant="caption">{t('settings.usage.note')}</Text>
          </View>
        </Group>

        <Group title={t('settings.group.maintenance')}>
          <View className="mx-4 overflow-hidden rounded-md border border-border bg-card">
            <SettingRow
              icon={<Icon icon={Gauge} size={16} tone="muted" />}
              title={t('settings.clearUsage')}
              description={t('settings.data.usageCount', { count: usageLog.length })}
              onPress={() => setConfirmClear(true)}
            />
          </View>
        </Group>
      </ScrollView>

      <Dialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title={t('settings.clearUsage.title')}
        description={t('settings.clearUsage.desc')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setConfirmClear(false)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onPress={() => {
                clearUsageLog();
                setConfirmClear(false);
              }}
            >
              <Text>{t('common.clear')}</Text>
            </Button>
          </>
        }
      />

      <Dialog
        open={pricingOpen}
        onOpenChange={setPricingOpen}
        title={t('settings.pricing')}
        description={t('settings.pricing.desc')}
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onPress={() => {
                for (const model of Object.keys(priceDrafts)) setPriceOverride(model, null);
                setPricingOpen(false);
              }}
            >
              <Text>{t('settings.pricing.reset')}</Text>
            </Button>
            <Button
              size="sm"
              onPress={() => {
                for (const [model, draft] of Object.entries(priceDrafts)) {
                  const input = Number.parseFloat(draft.input);
                  const output = Number.parseFloat(draft.output);
                  if (Number.isFinite(input) && Number.isFinite(output) && input >= 0 && output >= 0) {
                    setPriceOverride(model, { input, output });
                  } else {
                    setPriceOverride(model, null);
                  }
                }
                setPricingOpen(false);
              }}
            >
              <Text className="text-primary-foreground">{t('common.save')}</Text>
            </Button>
          </>
        }
      >
        <View className="gap-3">
          {Object.keys(priceDrafts).length === 0 ? (
            <Text variant="caption">{t('settings.pricing.empty')}</Text>
          ) : (
            Object.entries(priceDrafts).map(([model, draft]) => (
              <View key={model} className="gap-1">
                <Text variant="small">{model}</Text>
                <View className="flex-row gap-2">
                  <Input
                    value={draft.input}
                    onChangeText={(value) =>
                      setPriceDrafts((current) => ({ ...current, [model]: { ...draft, input: value } }))
                    }
                    placeholder={t('settings.pricing.input')}
                    keyboardType="decimal-pad"
                    className="flex-1"
                    testID={`price-input-${model}`}
                  />
                  <Input
                    value={draft.output}
                    onChangeText={(value) =>
                      setPriceDrafts((current) => ({ ...current, [model]: { ...draft, output: value } }))
                    }
                    placeholder={t('settings.pricing.output')}
                    keyboardType="decimal-pad"
                    className="flex-1"
                    testID={`price-output-${model}`}
                  />
                </View>
              </View>
            ))
          )}
        </View>
      </Dialog>
    </Screen>
  );
}
