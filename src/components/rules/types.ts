import type { TranslationKey } from '../../i18n';

export type RulesTranslate = (key: TranslationKey, values?: Record<string, string | number>) => string;
