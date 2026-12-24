import type { RoomSnapshot } from '../domain';
import { downloadBlob } from '../app/library/quizExport';
import { translate, type Locale } from '../i18n';
import { Icon } from '../ui/Icon';

/** Host-only: shares the final podium as a picture (system share sheet where files are supported, else a download). */
export function SharePodiumButton({ snapshot, locale, notify }: { snapshot: RoomSnapshot; locale: Locale; notify: (message: string, tone?: 'success' | 'error') => void }) {
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  const share = async () => {
    try {
      // Loaded on demand: it is only needed when the Host asks for the picture.
      const [{ renderPodiumImage }, { resultsFileStem }] = await Promise.all([import('../game/podiumImage'), import('../game/resultsReport')]);
      const blob = await renderPodiumImage(snapshot, locale);
      const name = `${resultsFileStem(snapshot.quiz.title).replace('-results-', '-podium-')}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: snapshot.quiz.title });
          return;
        } catch (error) {
          // A browser refuses the sheet when drawing the picture outlasted the tap, and some systems cannot open it: save it instead.
          if (!(error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'DataError'))) throw error;
        }
      }
      downloadBlob(blob, name);
      notify(t('sharePodiumImageSaved'), 'success');
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      notify(t('sharePodiumImageFailed'), 'error');
    }
  };
  return <button className="button button-quiet" onClick={() => void share()}><Icon name="share" /> {t('sharePodiumImage')}</button>;
}
