import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** React Native Reusables 的类名合并约定 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
