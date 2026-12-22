import type { Plugin } from 'vite';

/**
 * Tells `theme-init.js` where the language-table chunks live, so the one the visitor reads is fetched together with
 * the main script instead of after it. The hashed chunk names are only known once the bundle exists.
 */
export function tapquizLocalePreload(): Plugin {
  let base = '/';
  return {
    name: 'tapquiz-locale-preload',
    apply: 'build',
    configResolved(config) {
      base = config.base.endsWith('/') ? config.base : `${config.base}/`;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, context) {
        const chunks: Record<string, string> = {};
        for (const chunk of Object.values(context.bundle ?? {})) {
          if (chunk.type !== 'chunk') continue;
          const locale = /dictionaries\.(en|pl)\.ts$/.exec(chunk.facadeModuleId ?? '')?.[1];
          if (locale) chunks[locale] = base + chunk.fileName;
        }
        if (!chunks.en || !chunks.pl) throw new Error('tapquiz-locale-preload: a language table is not a chunk of its own');
        return [{ tag: 'meta', attrs: { name: 'tapquiz-locale-chunks', content: JSON.stringify(chunks) }, injectTo: 'head-prepend' }];
      },
    },
  };
}
