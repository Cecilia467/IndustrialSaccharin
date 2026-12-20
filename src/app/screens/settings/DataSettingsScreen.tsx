import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Clipboard from 'expo-clipboard';
import { ClipboardPaste, Database, Download, ShieldAlert, Trash2, Upload } from '@/components/icons';
import { ScrollView } from '@/components/ui/scroll';

import { parseBackup, serializeBackup } from '@/core/backup';
import {
  decryptBackupAsync,
  encryptBackupAsync,
  isEncryptedBackup,
  type EncryptedBackup,
} from '@/core/crypto';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { Screen } from '@/components/screen';
import { ScreenHeader } from '@/components/screen-header';
import { SettingRow } from '@/components/setting-row';
import { pickTextFile, saveTextFile, timestampedName } from '@/services/backupFiles';
import {
  clearDiagnostics,
  exportDiagnostics,
  getDiagnostics,
  getWebhookUrl,
  loadDiagnostics,
  reportDiagnostics,
  setWebhookUrl,
  subscribeDiagnostics,
  type DiagnosticEntry,
} from '@/services/diagnostics';
import { useT } from '@/i18n';
import { useAppStore } from '@/state/useAppStore';
import type { RootStackParamList } from '@/app/navigation';
import { Group } from './settings-ui';

type Props = NativeStackScreenProps<RootStackParamList, 'SettingsData'>;

type Transfer = { ok: boolean; text: string } | null;

export function DataSettingsScreen({ navigation }: Props) {
  const t = useT();

  const conversations = useAppStore((s) => s.conversations);
  const applyImport = useAppStore((s) => s.applyImport);
  const deleteConversation = useAppStore((s) => s.deleteConversation);
  const resetAll = useAppStore((s) => s.resetAll);
  const canEncrypt = useAppStore((s) => s.features.encryptedBackup);
  const canReport = useAppStore((s) => s.features.diagnosticsReport);

  const [transfer, setTransfer] = useState<Transfer>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportPass, setExportPass] = useState('');
  const [exportPass2, setExportPass2] = useState('');
  const [encryptedImport, setEncryptedImport] = useState<EncryptedBackup | null>(null);
  const [importPass, setImportPass] = useState('');
  const [cryptoError, setCryptoError] = useState('');
  /** 加密 / 解密进行中：显示进度条并锁住按钮，避免用户以为卡死 */
  const [cryptoBusy, setCryptoBusy] = useState(false);
  const [cryptoProgress, setCryptoProgress] = useState(0);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [diagOpen, setDiagOpen] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticEntry[]>(getDiagnostics());
  const [webhookInput, setWebhookInput] = useState(() => getWebhookUrl() ?? '');
  const [diagStatus, setDiagStatus] = useState('');

  useEffect(() => {
    void loadDiagnostics();
    return subscribeDiagnostics(() => setDiagnostics(getDiagnostics()));
  }, []);

  /** 导出快照：智能体 / 对话 / 接口 / 用量 + 全部全局设置 */
  const backupSource = () => {
    const state = useAppStore.getState();
    return {
      agents: state.agents,
      conversations: state.conversations,
      providers: state.providers,
      usageLog: state.usageLog,
      activeProviderId: state.activeProviderId,
      contextLimit: state.contextLimit,
      requestTimeoutMs: state.requestTimeoutMs,
      retryCount: state.retryCount,
      sendKey: state.sendKey,
      chatFontScale: state.chatFontScale,
      defaultAgentMode: state.defaultAgentMode,
      defaultReplyLength: state.defaultReplyLength,
      language: state.language,
      features: state.features,
      promptConfig: state.promptConfig,
      capabilities: state.capabilities,
      priceOverrides: state.priceOverrides,
    };
  };

  const applyImportedRaw = (raw: string) => {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      setTransfer({ ok: false, text: t('settings.import.invalidJson') });
      return;
    }

    if (isEncryptedBackup(json)) {
      setImportPass('');
      setCryptoError('');
      setEncryptedImport(json);
      return;
    }

    const parsed = parseBackup(raw);
    if (!parsed.ok) {
      setTransfer({ ok: false, text: parsed.error });
      return;
    }
    const added = applyImport(parsed.payload);
    setTransfer({
      ok: true,
      text:
        t('settings.import.summary', {
          agents: added.agents,
          conversations: added.conversations,
          providers: added.providers,
        }) + (added.settings ? t('settings.import.settingsApplied') : ''),
    });
  };

  return (
    <Screen>
      <ScreenHeader title={t('settings.page.data')} onBack={() => navigation.goBack()} />
      <ScrollView className="flex-1" contentContainerClassName="pb-16">
        <Group title={t('settings.group.backup')}>
          <View className="mx-4 overflow-hidden rounded-md border border-border bg-card">
            <SettingRow
              icon={<Icon icon={Upload} size={16} tone="muted" />}
              title={t('settings.export')}
              description={t('settings.export.desc')}
              onPress={async () => {
                const raw = serializeBackup(backupSource());
                await saveTextFile(
                  timestampedName('industrial-saccharin-backup', 'json'),
                  raw,
                  'application/json',
                );
              }}
            />
            <Separator />
            {canEncrypt ? (
              <>
                <SettingRow
                  icon={<Icon icon={ShieldAlert} size={16} tone="muted" />}
                  title={t('settings.exportEncrypted')}
                  description={t('settings.exportEncrypted.desc')}
                  onPress={() => {
                    setCryptoError('');
                    setExportPass('');
                    setExportPass2('');
                    setExportOpen(true);
                  }}
                />
                <Separator />
              </>
            ) : null}
            <SettingRow
              icon={<Icon icon={Download} size={16} tone="muted" />}
              title={t('settings.import')}
              description={t('settings.import.desc')}
              onPress={async () => {
                try {
                  const raw = await pickTextFile();
                  if (!raw) return;
                  applyImportedRaw(raw);
                } catch (caught) {
                  setTransfer({
                    ok: false,
                    text: caught instanceof Error ? caught.message : t('settings.import.failed'),
                  });
                }
              }}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={ClipboardPaste} size={16} tone="muted" />}
              title={t('settings.paste')}
              description={t('settings.paste.desc')}
              onPress={() => {
                setPasteText('');
                setPasteOpen(true);
              }}
            />
          </View>
        </Group>

        <Group title={t('settings.group.diagnostics')}>
          <View className="mx-4 overflow-hidden rounded-md border border-border bg-card">
            <SettingRow
              icon={<Icon icon={ShieldAlert} size={16} tone="muted" />}
              title={t('settings.diagnostics')}
              description={
                diagnostics.length > 0
                  ? t('settings.data.diagnosticsCount', { count: diagnostics.length })
                  : t('settings.data.diagnosticsNone')
              }
              onPress={() => setDiagOpen(true)}
            />
          </View>
        </Group>

        <Group title={t('settings.group.danger')}>
          <View className="mx-4 overflow-hidden rounded-md border border-border bg-card">
            <SettingRow
              icon={<Icon icon={Database} size={16} tone="muted" />}
              title={t('settings.clearChats')}
              description={t('settings.data.chatsCount', { count: conversations.length })}
              onPress={() => setConfirmWipe(true)}
            />
            <Separator />
            <SettingRow
              icon={<Icon icon={Trash2} size={16} tone="muted" />}
              title={t('settings.reset')}
              description={t('settings.reset.desc')}
              destructive
              onPress={() => setConfirmReset(true)}
            />
          </View>
        </Group>
      </ScrollView>

      <Dialog
        open={confirmWipe}
        onOpenChange={setConfirmWipe}
        title={t('settings.clearChats.title')}
        description={t('settings.clearChats.desc')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setConfirmWipe(false)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onPress={() => {
                conversations.forEach((conversation) => deleteConversation(conversation.id));
                setConfirmWipe(false);
              }}
            >
              <Text>{t('common.clear')}</Text>
            </Button>
          </>
        }
      />

      <Dialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t('settings.reset.title')}
        description={t('settings.reset.desc.long')}
        footer={
          <>
            <Button variant="ghost" size="sm" onPress={() => setConfirmReset(false)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onPress={async () => {
                await resetAll();
                setConfirmReset(false);
              }}
            >
              <Text>{t('common.wipeAll')}</Text>
            </Button>
          </>
        }
      />

      <Dialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        title={t('settings.paste')}
        description={t('settings.paste.long')}
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onPress={async () => {
                const text = await Clipboard.getStringAsync();
                if (text) setPasteText(text);
              }}
            >
              <Text>{t('settings.paste.readClipboard')}</Text>
            </Button>
            <Button
              size="sm"
              disabled={!pasteText.trim()}
              onPress={() => {
                const raw = pasteText;
                setPasteOpen(false);
                setPasteText('');
                applyImportedRaw(raw);
              }}
            >
              <Text className="text-primary-foreground">{t('settings.paste.import')}</Text>
            </Button>
          </>
        }
      >
        <Textarea
          value={pasteText}
          onChangeText={setPasteText}
          minHeight={140}
          maxLength={2_000_000}
          placeholder={t('settings.paste.placeholder')}
          testID="backup-json-input"
        />
      </Dialog>

      <Dialog
        open={exportOpen}
        onOpenChange={(open) => !cryptoBusy && setExportOpen(open)}
        title={t('settings.exportEncrypted')}
        description={t('settings.encrypted.desc')}
        footer={
          <>
            <Button variant="ghost" size="sm" disabled={cryptoBusy} onPress={() => setExportOpen(false)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              size="sm"
              testID="confirm-encrypt-export"
              disabled={exportPass.trim().length < 6 || exportPass !== exportPass2 || cryptoBusy}
              onPress={async () => {
                setCryptoError('');
                setCryptoBusy(true);
                setCryptoProgress(0);
                try {
                  const raw = serializeBackup(backupSource());
                  const payload = await encryptBackupAsync(raw, exportPass, setCryptoProgress);
                  await saveTextFile(
                    timestampedName('industrial-saccharin-backup-encrypted', 'json'),
                    JSON.stringify(payload, null, 2),
                    'application/json',
                  );
                  setExportOpen(false);
                  setTransfer({ ok: true, text: t('settings.encrypt.exported') });
                } catch (caught) {
                  setCryptoError(caught instanceof Error ? caught.message : t('settings.encrypt.failed'));
                } finally {
                  setCryptoBusy(false);
                  setCryptoProgress(0);
                }
              }}
            >
              <Text className="text-primary-foreground">{t('settings.exportEncrypted')}</Text>
            </Button>
          </>
        }
      >
        <View className="gap-2">
          <Input
            value={exportPass}
            onChangeText={setExportPass}
            placeholder={t('settings.encrypt.passPlaceholder')}
            secureTextEntry
            autoCapitalize="none"
            testID="export-pass"
          />
          <Input
            value={exportPass2}
            onChangeText={setExportPass2}
            placeholder={t('settings.encrypt.passRepeat')}
            secureTextEntry
            autoCapitalize="none"
            testID="export-pass2"
          />
          {exportPass.length > 0 && exportPass.length < 6 ? (
            <Text variant="caption" className="text-destructive">
              {t('settings.encrypt.tooShort')}
            </Text>
          ) : null}
          {exportPass2.length > 0 && exportPass !== exportPass2 ? (
            <Text variant="caption" className="text-destructive">
              {t('settings.encrypt.mismatch')}
            </Text>
          ) : null}
          {cryptoError ? (
            <Text variant="caption" className="text-destructive">
              {cryptoError}
            </Text>
          ) : null}
          {cryptoBusy ? (
            <View className="gap-1.5 pt-1">
              <Progress value={cryptoProgress} testID="crypto-progress" />
              <Text variant="caption">
                {t('settings.crypto.encrypting', { percent: Math.round(cryptoProgress * 100) })}
              </Text>
            </View>
          ) : null}
        </View>
      </Dialog>

      <Dialog
        open={Boolean(encryptedImport)}
        onOpenChange={(open) => !cryptoBusy && !open && setEncryptedImport(null)}
        title={t('settings.encryptedImport.title')}
        description={t('settings.encryptedImport.desc')}
        footer={
          <>
            <Button variant="ghost" size="sm" disabled={cryptoBusy} onPress={() => setEncryptedImport(null)}>
              <Text>{t('common.cancel')}</Text>
            </Button>
            <Button
              size="sm"
              testID="confirm-decrypt-import"
              disabled={importPass.length === 0 || cryptoBusy}
              onPress={async () => {
                if (!encryptedImport) return;
                setCryptoError('');
                setCryptoBusy(true);
                setCryptoProgress(0);
                try {
                  const plain = await decryptBackupAsync(encryptedImport, importPass, setCryptoProgress);
                  setEncryptedImport(null);
                  applyImportedRaw(plain);
                } catch (caught) {
                  setCryptoError(caught instanceof Error ? caught.message : t('settings.decrypt.failed'));
                } finally {
                  setCryptoBusy(false);
                  setCryptoProgress(0);
                }
              }}
            >
              <Text className="text-primary-foreground">{t('settings.decrypt.import')}</Text>
            </Button>
          </>
        }
      >
        <View className="gap-2">
          <Input
            value={importPass}
            onChangeText={setImportPass}
            placeholder={t('settings.decrypt.passPlaceholder')}
            secureTextEntry
            autoCapitalize="none"
            testID="import-pass"
          />
          {cryptoError ? (
            <Text variant="caption" className="text-destructive">
              {cryptoError}
            </Text>
          ) : null}
          {cryptoBusy ? (
            <View className="gap-1.5 pt-1">
              <Progress value={cryptoProgress} testID="crypto-progress-decrypt" />
              <Text variant="caption">
                {t('settings.crypto.decrypting', { percent: Math.round(cryptoProgress * 100) })}
              </Text>
            </View>
          ) : null}
        </View>
      </Dialog>

      <Dialog
        open={diagOpen}
        onOpenChange={setDiagOpen}
        title={t('settings.diagnostics')}
        description={t('settings.diagnostics.desc')}
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onPress={async () => {
                await clearDiagnostics();
              }}
            >
              <Text>{t('common.clear')}</Text>
            </Button>
            <Button size="sm" onPress={() => setDiagOpen(false)}>
              <Text className="text-primary-foreground">{t('settings.diag.gotIt')}</Text>
            </Button>
          </>
        }
      >
        <View className="gap-3">
          {canReport ? (
            <View className="gap-2 rounded-sm border border-border bg-card p-2.5">
              <Text variant="label">{t('settings.diag.webhook')}</Text>
              <Input
                value={webhookInput}
                onChangeText={setWebhookInput}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                testID="webhook-input"
              />
              <View className="flex-row flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onPress={async () => {
                    await setWebhookUrl(webhookInput);
                    setDiagStatus(
                      webhookInput.trim() ? t('settings.diag.saved') : t('settings.diag.disabled'),
                    );
                  }}
                >
                  <Text>{t('settings.diag.saveUrl')}</Text>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onPress={async () => {
                    const result = await reportDiagnostics();
                    setDiagStatus(result.message);
                  }}
                >
                  <Text>{t('settings.diag.report')}</Text>
                </Button>
              </View>
              <Text variant="caption">{t('settings.diag.footnote')}</Text>
            </View>
          ) : null}

          <View className="flex-row flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onPress={async () => {
                await Clipboard.setStringAsync(exportDiagnostics());
                setDiagStatus(t('settings.diag.copied'));
              }}
            >
              <Text>{t('common.copy')}</Text>
            </Button>
            <Button
              size="sm"
              variant="outline"
              onPress={async () => {
                await saveTextFile(
                  timestampedName('industrial-saccharin-diagnostics', 'json'),
                  exportDiagnostics(),
                  'application/json',
                );
                setDiagStatus(t('settings.diag.exported'));
              }}
            >
              <Text>{t('settings.diag.export')}</Text>
            </Button>
          </View>
          {diagStatus ? (
            <Text variant="caption" className="text-foreground">
              {diagStatus}
            </Text>
          ) : null}

          <View className="gap-2">
            {diagnostics.length === 0 ? (
              <Text variant="caption">{t('settings.diag.empty')}</Text>
            ) : (
              [...diagnostics].reverse().map((entry) => (
                <View key={entry.id} className="gap-0.5 rounded-sm border border-border bg-card p-2">
                  <Text variant="caption">{new Date(entry.at).toLocaleString()}</Text>
                  <Text variant="small">{entry.message.split('\n')[0]}</Text>
                </View>
              ))
            )}
          </View>
        </View>
      </Dialog>

      <Dialog
        open={Boolean(transfer)}
        onOpenChange={(open) => !open && setTransfer(null)}
        title={transfer?.ok ? t('settings.import.done') : t('settings.import.failedTitle')}
        description={transfer?.text}
        footer={
          <Button size="sm" onPress={() => setTransfer(null)}>
            <Text className="text-primary-foreground">{t('settings.diag.gotIt')}</Text>
          </Button>
        }
      />
    </Screen>
  );
}
