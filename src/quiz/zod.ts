// The only place zod is imported. zod/mini is tree-shakable (about a quarter of the size of classic zod in the bundle).
// `jitless` turns off validator compilation through `new Function`, which zod probes on the first schema. Our CSP
// does not allow `unsafe-eval`, so without it the browser console reports a script-src violation.
import * as z from 'zod/mini';

z.config({ jitless: true });

export { z };

/** Runs `fn` on the raw input before `schema` sees it (zod/mini has no `preprocess`). */
export function preprocess<T extends z.ZodMiniType>(fn: (value: unknown) => unknown, schema: T) {
  return z.pipe(z.transform(fn), schema);
}
