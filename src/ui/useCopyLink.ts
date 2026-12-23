import { useEffect, useRef, useState } from 'react';

const COPIED_MS = 2000;

/**
 * Copies a link shown in a read-only field. `copied` stays true for a moment, to label the button. A browser that refuses
 * the clipboard leaves the link selected in the field, ready to be copied by hand.
 */
export function useCopyLink(url: string) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch { field.current?.select(); }
  };
  return { field, copied, copy };
}
