import { useState } from 'react';
import { Icon } from '../ui/Icon';
import { ImageFileError, imageFileToDataUrl } from '../imageFile';
import { translate, type Locale, type TranslationKey } from '../i18n';
import { normalizeYouTubeVideoId, questionKindOf, type PendingMediaUpload, type Question, type QuestionKind } from '../domain';


export function QuestionEditor({ question, questionIndex, canDelete, issues, onMove, isFirst, isLast, onChange, onDelete, pendingMedia, onFileUpload, locale }: {
  question: Question;
  questionIndex: number;
  locale: Locale;
  canDelete: boolean;
  issues: string[];
  onMove: (direction: -1 | 1) => void;
  isFirst: boolean;
  isLast: boolean;
  onChange: (question: Question) => void;
  onDelete: () => void;
  pendingMedia?: PendingMediaUpload;
  onFileUpload: (file: File) => void;
}) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  const [brokenImage, setBrokenImage] = useState('');
  const [imageError, setImageError] = useState('');
  const pickImage = async (file: File) => {
    try {
      onChange({ ...question, imageUrl: await imageFileToDataUrl(file) });
      setImageError('');
    } catch (error) {
      const code = error instanceof ImageFileError ? error.code : 'read';
      setImageError(t(code === 'type' ? 'imageNotImage' : code === 'tooLarge' ? 'imageTooLarge' : 'imageReadError'));
    }
  };
  const setOption = (index: number, value: string) => {
    onChange({ ...question, options: question.options.map((item, optionIndex) => optionIndex === index ? value : item) });
  };
  const addOption = () => {
    if (question.options.length < 4) onChange({ ...question, options: [...question.options, ''] });
  };
  const removeOption = (index: number) => {
    const options = question.options.filter((_, optionIndex) => optionIndex !== index);
    const correctOptionIndex = question.correctOptionIndex >= options.length ? options.length - 1 : question.correctOptionIndex > index ? question.correctOptionIndex - 1 : question.correctOptionIndex;
    onChange({ ...question, options, correctOptionIndex });
  };
  const kind = questionKindOf(question);
  const changeKind = (next: QuestionKind) => {
    if (next === kind) return;
    if (next === 'TRUE_FALSE') {
      onChange({ ...question, kind: next, options: [t('trueLabel'), t('falseLabel')], correctOptionIndex: 0 });
    } else if (next === 'ORDERING') {
      const options = kind === 'CHOICE' ? question.options : ['', '', ''];
      onChange({ ...question, kind: next, options: options.length < 2 ? ['', ''] : options, correctOptionIndex: 0 });
    } else {
      onChange({ ...question, kind: next, options: kind === 'TRUE_FALSE' ? ['', ''] : question.options, correctOptionIndex: 0 });
    }
  };
  const moveItem = (index: number, direction: -1 | 1) => {
    const options = [...question.options];
    [options[index], options[index + direction]] = [options[index + direction], options[index]];
    onChange({ ...question, options });
  };
  return (
    <section className={`panel question-editor${issues.length ? ' has-issues' : ''}`}>
      <div className="question-editor-head"><span className="question-number">{t('questionNumber')} {String(questionIndex + 1).padStart(2, '0')}</span><span className="question-actions"><button type="button" className="icon-button" disabled={isFirst} aria-label={`${t('moveUp')} ${questionIndex + 1}`} onClick={() => onMove(-1)}><Icon name="arrowUp" /></button><button type="button" className="icon-button" disabled={isLast} aria-label={`${t('moveDown')} ${questionIndex + 1}`} onClick={() => onMove(1)}><Icon name="arrowDown" /></button>{canDelete && <button className="text-button danger" type="button" onClick={onDelete}>{t('remove')}</button>}</span></div>
      {issues.length > 0 && <ul className="form-error question-issues" role="alert">{issues.map((message, i) => <li key={i}>{message}</li>)}</ul>}
      <label className="prompt-label">{t('yourQuestion')}<textarea rows={2} maxLength={300} value={question.text} onChange={(event) => onChange({ ...question, text: event.target.value })} placeholder={t('askSomething')} required /><small className="char-counter">{question.text.length} / 300</small></label>
      <div className="media-field image-field">
        <label>{t('imageUrlOrDataUrl')}<input value={question.imageUrl?.startsWith('data:') ? '' : question.imageUrl ?? ''} onChange={(event) => { setImageError(''); onChange({ ...question, imageUrl: event.target.value }); }} placeholder={question.imageUrl?.startsWith('data:') ? t('imageEmbedded') : t('imageUrlPlaceholder')} /></label>
        <div className="image-field-actions">
          <label className="button button-quiet file-button">{t('imageFromDevice')}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { const file = event.target.files?.[0]; if (file) void pickImage(file); event.target.value = ''; }} /></label>
          {question.imageUrl && <button type="button" className="text-button danger" onClick={() => { setImageError(''); onChange({ ...question, imageUrl: undefined }); }}>{t('imageRemove')}</button>}
        </div>
        {imageError && <small className="form-error" role="alert">{imageError}</small>}
        {question.imageUrl && brokenImage === question.imageUrl && <small className="form-error">{t('imageLoadErrorEditor')}</small>}
        {question.imageUrl && brokenImage !== question.imageUrl && /^(https?:|data:image\/)/i.test(question.imageUrl) && <img className="editor-image-preview" src={question.imageUrl} alt={t('imagePreviewAlt')} onError={() => setBrokenImage(question.imageUrl ?? '')} />}
      </div>
      <div className="kind-picker" role="group" aria-label={t('questionKind')}>
        {([['CHOICE', 'kindChoice'], ['TRUE_FALSE', 'kindTrueFalse'], ['ORDERING', 'kindOrdering']] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={kind === value} onClick={() => changeKind(value)}>{t(label)}</button>
        ))}
      </div>
      <div className="answer-editor-label"><span>{t('answerOptions')}</span><small>{kind === 'ORDERING' ? t('orderItemsHint') : t('markCorrect')}</small></div>
      <div className="editor-options">
        {question.options.map((option, index) => (
          <div key={index} className={`editor-option option-editor-${index}`}>
            <span className="option-letter">{kind === 'ORDERING' ? index + 1 : String.fromCharCode(65 + index)}</span>
            <input value={option} maxLength={150} readOnly={kind === 'TRUE_FALSE'} onChange={(event) => setOption(index, event.target.value)} placeholder={kind === 'ORDERING' ? `${t('orderItemLabel')} ${index + 1}` : `${t('answerLabel')} ${String.fromCharCode(65 + index)}`} required />
            {kind !== 'ORDERING' && <label className="correct-picker" title={t('markCorrect')}><input type="radio" name={`correct-${questionIndex}`} checked={question.correctOptionIndex === index} onChange={() => onChange({ ...question, correctOptionIndex: index })} /><Icon name="check" /></label>}
            {kind === 'ORDERING' && <span className="order-move"><button type="button" disabled={index === 0} aria-label={`${t('moveUp')} ${index + 1}`} onClick={() => moveItem(index, -1)}><Icon name="arrowUp" size="1.1em" /></button><button type="button" disabled={index === question.options.length - 1} aria-label={`${t('moveDown')} ${index + 1}`} onClick={() => moveItem(index, 1)}><Icon name="arrowDown" size="1.1em" /></button></span>}
            {kind !== 'TRUE_FALSE' && question.options.length > 2 && <button type="button" className="remove-option" aria-label={`${t('removeAnswer')} ${index + 1}`} onClick={() => removeOption(index)}><Icon name="close" /></button>}
          </div>
        ))}
      </div>
      {kind !== 'TRUE_FALSE' && question.options.length < 4 && <button className="add-option" type="button" onClick={addOption}>{t('addAnswerOption')}</button>}
      <div className="question-settings">
        <label className="time-field">{t('timeLimitSeconds')}<input type="number" min={5} max={120} step={1} value={question.timeLimit} onChange={(event) => onChange({ ...question, timeLimit: Number(event.target.value) })} /></label>
        <label className="time-field">{t('pointsWeight')}<input type="number" min={0.01} step="any" value={question.pointsWeight} onChange={(event) => onChange({ ...question, pointsWeight: Number(event.target.value) })} /></label>
      </div>
      <label className="media-field">{t('audioVideoSource')}
        <select value={question.audioSourceType ?? ''} onChange={(event) => {
          const value = event.target.value;
          const audioSourceType = value === 'url' || value === 'youtube' || value === 'base64' || value === 'upload'
            ? value
            : undefined;
          onChange({
            ...question,
            audioSourceType,
            audioUrl: undefined,
            youtubeVideoId: undefined,
            uploadedMediaId: undefined,
            uploadedMediaName: undefined,
            uploadedMediaMimeType: undefined,
          });
        }}>
          <option value="">{t('noAudioVideo')}</option>
          <option value="url">{t('externalUrl')}</option>
          <option value="youtube">YouTube</option>
          <option value="base64">{t('embeddedBase64')}</option>
          <option value="upload">{t('uploadFromDevice')}</option>
        </select>
      </label>
      {question.audioSourceType === 'url' && <label className="media-field">{t('audioVideoUrl')}<input type="url" value={question.audioUrl ?? ''} onChange={(event) => onChange({ ...question, audioUrl: event.target.value })} placeholder="https://…" /></label>}
      {question.audioSourceType === 'youtube' && <label className="media-field">{t('youtubeVideoId')}<input required value={question.youtubeVideoId ?? ''} onChange={(event) => {
        const value = event.target.value;
        onChange({ ...question, youtubeVideoId: normalizeYouTubeVideoId(value) ?? value });
      }} placeholder={t('videoIdPlaceholder')} />
        {question.youtubeVideoId && !normalizeYouTubeVideoId(question.youtubeVideoId) && <small className="form-error">{t('invalidYoutubeVideoId')}</small>}
      </label>}
      {question.audioSourceType === 'base64' && <label className="media-field">{t('audioVideoDataUrl')}<textarea value={question.audioUrl ?? ''} onChange={(event) => onChange({ ...question, audioUrl: event.target.value })} placeholder="data:audio/mpeg;base64,…" rows={3} /></label>}
      {question.audioSourceType === 'upload' && (
        <div className="media-upload">
          {pendingMedia ? <p className="inline-alert">{t('missingMediaForQuestion', { name: pendingMedia.expectedName })} {questionIndex + 1}.</p> :
            <p>{question.uploadedMediaName ? `${t('savedMedia')}: ${question.uploadedMediaName}` : t('noMediaAttached')}</p>}
          <label className="button button-quiet file-button">{t('uploadAudioVideo')}<input
            type="file"
            accept=".mp3,.mpeg,.ogg,.wav,.webm,.mp4,audio/*,video/mp4,video/webm"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onFileUpload(file);
              event.target.value = '';
            }}
          /></label>
        </div>
      )}
      {question.audioSourceType && <div className="clip-settings">
        <label>{t('clipStartSeconds')}<input type="number" min={0} step="any" value={question.audioStartSec} onChange={(event) => onChange({ ...question, audioStartSec: Number(event.target.value) })} /></label>
        <label>{t('clipEndSeconds')}<input type="number" min={0} step="any" value={question.audioEndSec ?? ''} onChange={(event) => onChange({ ...question, audioEndSec: event.target.value === '' ? undefined : Number(event.target.value), audioDurationSec: undefined })} /></label>
        <label>{t('clipDurationSeconds')}<input type="number" min={0.01} step="any" value={question.audioDurationSec ?? ''} onChange={(event) => onChange({ ...question, audioDurationSec: event.target.value === '' ? undefined : Number(event.target.value), audioEndSec: undefined })} /></label>
      </div>}
    </section>
  );
}
