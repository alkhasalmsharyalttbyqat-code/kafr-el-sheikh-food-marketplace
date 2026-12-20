import { ar } from './ar';

export type TranslationKey = keyof typeof ar;

/** The whole product is RTL. Layout must use logical start/end properties. */
export const direction = 'rtl' as const;
export const isRtl = true;

export function t(key: TranslationKey, params?: Readonly<Record<string, string | number>>): string {
  const template: string = ar[key] ?? key;
  if (params === undefined) return template;
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = params[name];
    return value === undefined ? `{${name}}` : String(value);
  });
}

const numberFormatter = new Intl.NumberFormat('ar-EG-u-nu-latn');

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export { ar };
