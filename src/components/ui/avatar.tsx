import { Image, View } from 'react-native';

import { cn } from '@/lib/utils';
import { Text } from './text';

const SIZES = {
  sm: { box: 'h-8 w-8', text: 'text-sm', px: 32, radius: 0 },
  md: { box: 'h-11 w-11', text: 'text-lg', px: 44, radius: 0 },
  lg: { box: 'h-16 w-16', text: 'text-2xl', px: 64, radius: 0 },
  xl: { box: 'h-24 w-24', text: 'text-4xl', px: 96, radius: 0 },
} as const;

/** 名字首字（母）：中文取第一个字，英文取首字母并大写 */
export function avatarInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const first = Array.from(trimmed)[0] ?? '?';
  return /^[a-z]$/i.test(first) ? first.toUpperCase() : first;
}

export interface AvatarProps {
  name: string;
  imageUri?: string;
  size?: keyof typeof SIZES;
  className?: string;
}

/** 扁平头像：有图用图，没图用名字首字，无阴影、无渐变 */
export function Avatar({ name, imageUri, size = 'md', className }: AvatarProps) {
  const spec = SIZES[size];

  return (
    <View
      className={cn('overflow-hidden border border-border bg-secondary', spec.box, className)}
      style={{ borderRadius: spec.radius }}
    >
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={{ width: spec.px, height: spec.px }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className={cn('font-semibold text-foreground', spec.text)}>{avatarInitial(name)}</Text>
        </View>
      )}
    </View>
  );
}
