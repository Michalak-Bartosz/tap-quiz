import type { EditorText } from './editorText';
import type { LinkService } from './linkService';

const WRONG_PAGE = { youtube: 'linkYoutubePage', jamendo: 'linkJamendoPage', wikimedia: 'linkWikimediaPage', soundcloud: 'linkSoundcloudPage' } as const;

/** Why a link cannot be used, when its address alone says so; `''` when it is worth trying. */
export function linkProblem(link: LinkService, tx: EditorText): string {
  if (link.service === 'unsupported') return tx('linkUnsupported', { service: link.name });
  return link.service === 'wrongPage' ? tx(WRONG_PAGE[link.page]) : '';
}
