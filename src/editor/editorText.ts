import { useMemo } from 'react';
import { interpolate, type CopyValues } from '../i18n/format';
import type { Locale } from '../i18n';
import { editorPanelCopy } from '../i18n/copy/editorPanel';

export type EditorTextKey = keyof typeof editorPanelCopy.en;

/** Exported for tests that check the copy against the labels of the real UI. */
export const editorDictionaries: Record<Locale, Record<EditorTextKey, string>> = editorPanelCopy;

export type EditorText = (key: EditorTextKey, values?: CopyValues) => string;

export function editorText(locale: Locale): EditorText {
  const dictionary = editorDictionaries[locale];
  return (key, values) => interpolate(dictionary[key], values);
}

export function useEditorText(locale: Locale): EditorText {
  return useMemo(() => editorText(locale), [locale]);
}
