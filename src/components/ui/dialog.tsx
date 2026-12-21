import { Modal, Pressable, View, KeyboardAvoidingView, Platform } from 'react-native';

import { cn } from '@/lib/utils';
import { useT } from '@/i18n';
import { useThemeVars } from '@/theme/useThemeVars';
import { Icon } from './icon';
import { ScrollView } from './scroll';
import { X } from '@/components/icons';
import { Button } from './button';
import { EditFocusScope } from './edit-focus';
import { Text } from './text';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  /** 是否显示右上角关闭按钮 */
  showClose?: boolean;
}

/**
 * 遮罩层弹窗。用 RN Modal 实现，保证 iOS / Android / Web 行为一致；
 * 内容区限制最大高度并允许滚动，避免小屏键盘遮挡。
 * 底部操作区统一为 36px 高的 sm 按钮，保证「取消 / 确认」成对时高度一致。
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
  showClose = true,
}: DialogProps) {
  const themeVars = useThemeVars();
  const t = useT();

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={() => onOpenChange(false)}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={themeVars}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <Pressable
          className="flex-1 items-center justify-center bg-black/60 p-5"
          onPress={() => onOpenChange(false)}
        >
          <Pressable
            className={cn('w-full max-w-lg rounded-xl border border-border bg-popover p-5', className)}
            onPress={(event) => event.stopPropagation()}
          >
            <View className="mb-3 flex-row items-start justify-between gap-3">
              <View className="flex-1 gap-1">
                {title ? <Text variant="h3">{title}</Text> : null}
                {description ? <Text variant="muted">{description}</Text> : null}
              </View>
              {showClose ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  accessibilityLabel={t('common.close')}
                  hitSlop={10}
                  onPress={() => onOpenChange(false)}
                >
                  <Icon icon={X} size={16} tone="muted" />
                </Button>
              ) : null}
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerClassName="gap-3"
              style={{ maxHeight: 460 }}
            >
              <EditFocusScope>{children}</EditFocusScope>
            </ScrollView>

            {footer ? (
              <View className="mt-4 min-h-9 flex-row items-center justify-end gap-2">{footer}</View>
            ) : null}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
