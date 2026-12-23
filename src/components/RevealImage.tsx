import { ImageStage } from '../media/ImageStage';
import { translate, type Locale } from '../i18n';
import type { Question } from '../domain';

/** A picture with a starting zoom stays on the answer summary (Host and Practice): once the answer is shown it zooms out to the whole frame, unless the author keeps it framed. */
export function hasRevealImage(question: Question): boolean {
  return Boolean(question.imageUrl) && (question.imageZoom ?? 1) > 1;
}

export function RevealImage({ question, locale }: { question: Question; locale: Locale }) {
  if (!question.imageUrl) return null;
  return (
    <div className="reveal-image">
      <ImageStage
        src={question.imageUrl}
        alt={question.imageAlt ?? ''}
        focus={question.imageFocus}
        startZoom={question.imageZoom}
        zoomOutOnReveal={question.imageRevealZoomOut !== false}
        labels={{
          error: translate(locale, 'questionImageLoadError'),
          retry: translate(locale, 'imageLoadRetry'),
          reset: translate(locale, 'imageZoomReset'),
        }}
      />
    </div>
  );
}
