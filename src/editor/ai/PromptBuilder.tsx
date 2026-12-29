import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { QUIZ_LANGUAGES, type QuizLanguage } from '../../domain';
import type { Locale, TranslationKey } from '../../i18n';
import { DIFFICULTIES, buildPrompt, type Difficulty } from '../../ai/buildPrompt';
import { DELIVERY_SHARES, PROMPT_DELIVERIES, PROMPT_KINDS, PROMPT_MEDIA, PROMPT_TONES, type PromptDelivery, type PromptKind, type PromptMedia, type PromptRules, type PromptTone } from '../../ai/promptHints';
import { PROMPT_SCENARIOS, matchingScenario, type PromptScenario } from '../../ai/scenarios';
import { ADD_COUNT_MAX, COUNT_MAX, COUNT_MIN, LINKS_MAX, PROMPT_ANSWERING, TIME_LIMITS, allowedKinds, clampAddCount, clampCount, defaultSettings, exactTotal, isPromptLink, loadPromptSettings, promptLanguages, savePromptSettings, settingsToOptions, type PromptAnswering, type PromptSettings, type PromptTarget } from '../../ai/promptSettings';
import { QUIZ_FORMAT_TEXT, docsUrl } from '../../ai/quizFormat';
import { QUIZ_COLOR_IDS, QUIZ_ICON_IDS } from '../../quiz/quizIconCatalog';
import { QuizAppearancePicker } from '../../components/QuizAppearancePicker';
import type { PromptScope } from './PasteStep';
import { ROOM_PRESET_IDS, ROOM_PRESET_LABELS } from '../../game/rulePresets';
import { Icon } from '../../ui/Icon';
import { Select } from '../../ui/Select';
import { CheckRow } from '../../ui/CheckRow';
import { LabelWithTip } from '../../ui/InfoTip';

const LANGUAGE_NAMES: Record<QuizLanguage, string> = { en: 'English', pl: 'Polski' };
const KIND_LABELS: Record<PromptKind, TranslationKey> = {
  CHOICE: 'kindChoice', MULTI: 'kindMulti', TRUE_FALSE: 'kindTrueFalse', ORDERING: 'kindOrdering', SLIDER: 'kindSlider', TEXT: 'kindText', ORAL: 'kindOral',
};
const ANSWERING_LABELS: Record<PromptAnswering, TranslationKey> = { everyone: 'aiAnsweringEveryone', buzzer: 'aiAnsweringBuzzer', single: 'aiAnsweringSingle', mix: 'aiAnsweringMix' };
const MEDIA_LABELS: Record<PromptMedia, TranslationKey> = { find: 'aiMediaFind', mine: 'aiMediaMine', none: 'aiMediaNone' };
const DELIVERY_LABELS: Record<PromptDelivery, TranslationKey> = { buzzer: 'aiDeliveryBuzzer', single: 'aiDeliverySingle' };
const DIFFICULTY_LABELS: Record<Difficulty, TranslationKey> = { easy: 'aiDifficultyEasy', medium: 'aiDifficultyMedium', hard: 'aiDifficultyHard', mixed: 'aiDifficultyMixed' };
const TONE_LABELS: Record<PromptTone, TranslationKey> = { neutral: 'aiToneNeutral', playful: 'aiTonePlayful', formal: 'aiToneFormal', kids: 'aiToneKids' };
const ASSISTANTS = [
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
];

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

function Chips<T extends string | number>({ label, labelId, tip, value, options, onChange }: {
  label: string; labelId: string; tip?: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void;
}) {
  return (
    <div className="field-group"><LabelWithTip id={labelId} label={label} tip={tip} />
      <div className="ai-chips" role="group" aria-labelledby={labelId}>
        {options.map((option) => (
          <button key={String(option.value)} type="button" className={`ai-chip ${value === option.value ? 'active' : ''}`} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.label}</button>
        ))}
      </div>
    </div>
  );
}

/** A section of the builder. Essential ones are always open; the rest fold away, and say what they hold in a short summary. */
function Section({ title, summary, open, children }: { title: string; summary?: string; open?: boolean; children: ReactNode }) {
  if (open) return <section className="ai-section"><h2 className="ai-section-title">{title}</h2><div className="ai-section-body">{children}</div></section>;
  return (
    <details className="ai-section ai-fold">
      <summary className="disclosure"><span className="ai-section-title">{title}</span>{summary && <small>{summary}</small>}</summary>
      <div className="ai-section-body">{children}</div>
    </details>
  );
}

export function PromptBuilder({ locale, t, scope, target, edited, onEdited, onCopy, onNext }: { locale: Locale; t: Translate; scope: PromptScope; target: PromptTarget; edited: string | null; onEdited: (prompt: string | null) => void; onCopy: (text: string, success: TranslationKey) => void; onNext: () => void }) {
  const adding = scope === 'add';
  const [settings, setSettings] = useState<PromptSettings>(loadPromptSettings);
  const languages = promptLanguages(settings, locale);
  const update = (patch: Partial<PromptSettings>) => setSettings((current) => ({ ...current, ...patch }));
  useEffect(() => savePromptSettings(settings), [settings]);

  const generated = useMemo(() => buildPrompt(settingsToOptions(settings, locale, { docsUrl: docsUrl(), formatText: QUIZ_FORMAT_TEXT, icons: QUIZ_ICON_IDS, colors: QUIZ_COLOR_IDS, ...(adding ? { target } : {}) })), [settings, locale, adding, target]);
  const prompt = edited ?? generated;
  const exact = settings.mix === 'exact';
  // On a phone the note about web search is far below the copy button, so copying says it too.
  const copyPrompt = () => onCopy(prompt, settings.media === 'find' ? 'aiPromptCopiedSearch' : 'aiPromptCopied');
  const count = exact ? exactTotal(settings) : adding ? clampAddCount(settings.addCountText) : clampCount(settings.countText);
  const scenario = matchingScenario(settings);
  const hasChoice = exact ? settings.kindCounts.CHOICE > 0 : settings.kinds.includes('CHOICE');

  const applyScenario = (next: PromptScenario | undefined) => {
    const base = defaultSettings();
    update(next
      ? { kinds: next.kinds, rules: next.rules, deliveries: next.deliveries, answering: next.answering, musicClips: next.musicClips, countText: String(next.count), mix: 'even', ...(next.musicClips && settings.media === 'none' ? { media: 'find' as const } : {}) }
      : { kinds: base.kinds, rules: base.rules, deliveries: base.deliveries, answering: base.answering, musicClips: false });
  };
  const toggleKind = (kind: PromptKind) => update({
    kinds: settings.kinds.includes(kind)
      ? settings.kinds.length > 1 ? settings.kinds.filter((entry) => entry !== kind) : settings.kinds
      : PROMPT_KINDS.filter((entry) => entry === kind || settings.kinds.includes(entry)),
  });
  const toggleDelivery = (delivery: PromptDelivery) => update({
    deliveries: settings.deliveries.includes(delivery) ? settings.deliveries.filter((entry) => entry !== delivery) : PROMPT_DELIVERIES.filter((entry) => entry === delivery || settings.deliveries.includes(entry)),
  });
  const setAnswering = (answering: PromptAnswering) => {
    const allowed = allowedKinds(answering);
    const kept = settings.kinds.filter((kind) => allowed.includes(kind));
    update({
      answering,
      kinds: kept.length ? kept : allowed.filter((kind) => kind !== 'ORAL' && kind !== 'SLIDER' && kind !== 'ORDERING'),
      kindCounts: Object.fromEntries(PROMPT_KINDS.map((kind) => [kind, allowed.includes(kind) ? settings.kindCounts[kind] : 0])) as PromptSettings['kindCounts'],
      ...(answering === 'mix' && !settings.deliveries.length ? { deliveries: ['buzzer' as PromptDelivery] } : {}),
    });
  };
  const allowed = allowedKinds(settings.answering);
  const usedKinds = exact ? PROMPT_KINDS.filter((kind) => settings.kindCounts[kind] > 0) : settings.kinds;
  const setLink = (index: number, patch: Partial<{ url: string; note: string }>) => update({ links: settings.links.map((link, i) => i === index ? { ...link, ...patch } : link) });
  const linkProblem = (url: string) => url.trim() !== '' && !isPromptLink(url);

  const kindName = (kind: PromptKind) => t(KIND_LABELS[kind]);
  const styleSummary = [settings.tone !== 'neutral' ? t(TONE_LABELS[settings.tone]) : '', adding ? '' : settings.title, settings.avoid ? t('aiAvoid') : '', settings.notes ? t('aiNotes') : ''].filter(Boolean).join(' · ');

  return (
    <div className="ai-builder">
      <div className="ai-copybar">
        <button className="button button-primary" onClick={copyPrompt}><Icon name="contentCopy" /> {t('aiCopyPrompt')}</button>
        <button className="button button-quiet" onClick={onNext}>{t('aiNextStep')} <Icon name="arrowForward" /></button>
      </div>
      <div className="ai-steps">
        <Section open title={t('aiSectionQuiz')}>
          <div className="ai-form">
            <label className="ai-wide">{t('aiTopic')}
              <input value={settings.topic} maxLength={160} onChange={(event) => update({ topic: event.target.value })} placeholder={adding && target.title ? target.title : t('aiTopicPlaceholder')} />
            </label>
            <label className="ai-wide">{t('aiAudience')}
              <input value={settings.audience} maxLength={120} onChange={(event) => update({ audience: event.target.value })} placeholder={t('aiAudiencePlaceholder')} />
            </label>
            {!adding && <><div className="field-group"><span id="ai-lang-label">{t('aiQuizLanguage')}</span>
              <Select labelledBy="ai-lang-label" value={languages.language} onChange={(language) => update({ language, translateTo: settings.translateTo === language ? '' : settings.translateTo })}
                options={QUIZ_LANGUAGES.map((entry) => ({ value: entry, label: LANGUAGE_NAMES[entry] }))} /></div>
            <div className="field-group"><span id="ai-trans-label">{t('aiTranslateTo')}</span>
              <Select labelledBy="ai-trans-label" value={languages.translateTo} onChange={(translateTo) => update({ translateTo })}
                options={[{ value: '', label: t('aiTranslateNone') } as { value: QuizLanguage | ''; label: string },
                  ...QUIZ_LANGUAGES.filter((entry) => entry !== languages.language).map((entry) => ({ value: entry, label: LANGUAGE_NAMES[entry] }))]} /></div></>}
          </div>
        </Section>

        <Section open title={t('aiSectionQuestions')}>
          {!adding && <Chips label={t('aiScenario')} labelId="ai-scenario-label" tip={t('aiScenarioHint')} value={scenario?.id ?? 'custom'}
            options={[{ value: 'custom', label: t('aiScenarioCustom') }, ...PROMPT_SCENARIOS.map((entry) => ({ value: entry.id as string, label: t(ROOM_PRESET_LABELS[entry.id]) }))]}
            onChange={(id) => applyScenario(PROMPT_SCENARIOS.find((entry) => entry.id === id))} />}
          <Chips label={t('aiMix')} labelId="ai-mix-label" tip={t('aiMixHint')} value={settings.mix}
            options={[{ value: 'even', label: t('aiMixEven') }, { value: 'exact', label: t('aiMixExact') }]} onChange={(mix) => update({ mix })} />
          {!exact && (
            <div className="ai-form">
              {adding ? (
                <label>{t('aiAddCount')}
                  <input type="number" min={1} max={ADD_COUNT_MAX} value={settings.addCountText} onChange={(event) => update({ addCountText: event.target.value })} onBlur={() => update({ addCountText: String(clampAddCount(settings.addCountText)) })} />
                </label>
              ) : (
                <label>{t('aiQuestionCount')}
                  <input type="number" min={COUNT_MIN} max={COUNT_MAX} value={settings.countText} onChange={(event) => update({ countText: event.target.value })} onBlur={() => update({ countText: String(clampCount(settings.countText)) })} />
                </label>
              )}
              <div className="field-group ai-wide"><LabelWithTip id="ai-kinds-label" label={t('aiKinds')} tip={t('aiKindsHint')} />
                <div className="ai-chips" role="group" aria-labelledby="ai-kinds-label">
                  {PROMPT_KINDS.map((kind) => (
                    <button key={kind} type="button" className={`ai-chip ${settings.kinds.includes(kind) ? 'active' : ''}`} aria-pressed={settings.kinds.includes(kind)} disabled={!allowed.includes(kind)} onClick={() => toggleKind(kind)}>{kindName(kind)}</button>
                  ))}
                </div></div>
            </div>
          )}
          {exact && (
            <div className="ai-counts" role="group" aria-label={t('aiMixExact')}>
              {PROMPT_KINDS.map((kind) => (
                <label key={kind} className="ai-count-row"><span>{kindName(kind)}</span>
                  <input type="number" min={0} max={COUNT_MAX} value={String(settings.kindCounts[kind])} aria-label={kindName(kind)} disabled={!allowed.includes(kind)}
                    onChange={(event) => update({ kindCounts: { ...settings.kindCounts, [kind]: Math.min(COUNT_MAX, Math.max(0, Math.round(Number(event.target.value)) || 0)) } })} />
                </label>
              ))}
              <p className="ai-count-total" role="status">{count ? t('aiCountTotal', { count }) : t('aiCountNone', { count: adding ? clampAddCount(settings.addCountText) : clampCount(settings.countText) })}</p>
            </div>
          )}
          <Chips label={t('aiDifficulty')} labelId="ai-diff-label" value={settings.difficulty} options={DIFFICULTIES.map((entry) => ({ value: entry, label: t(DIFFICULTY_LABELS[entry]) }))} onChange={(difficulty) => update({ difficulty })} />
          <CheckRow card checked={settings.ramp} onChange={(ramp) => update({ ramp })} label={t('aiRamp')} tip={t('aiRampHint')} />
          <div className="ai-form">
            {hasChoice && <Chips label={t('aiChoiceOptions')} labelId="ai-choice-label" value={String(settings.choiceOptions)}
              options={[{ value: 'auto', label: t('aiAuto') }, ...[2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))]}
              onChange={(value) => update({ choiceOptions: value === 'auto' ? 'auto' : Number(value) as 2 | 3 | 4 })} />}
          </div>
          <Chips label={t('aiTimeLimit')} labelId="ai-time-label" tip={t('aiTimeLimitHint')} value={settings.timeMode}
            options={[{ value: 'auto', label: t('aiAuto') }, { value: 'fixed', label: t('aiTimeFixed') }, { value: 'perType', label: t('aiTimePerType') }]} onChange={(timeMode) => update({ timeMode })} />
          {settings.timeMode === 'fixed' && (
            <div className="ai-chips" role="group" aria-label={t('aiTimeLimit')}>
              {TIME_LIMITS.map((seconds) => (
                <button key={seconds} type="button" className={`ai-chip ${settings.timeLimit === seconds ? 'active' : ''}`} aria-pressed={settings.timeLimit === seconds} onClick={() => update({ timeLimit: seconds })}>{seconds} s</button>
              ))}
            </div>
          )}
          {settings.timeMode === 'perType' && (
            <div className="ai-counts" role="group" aria-label={t('aiTimePerType')}>
              {usedKinds.map((kind) => (
                <div key={kind} className="ai-count-row"><span id={`ai-time-${kind}`}>{kindName(kind)}</span>
                  <Select labelledBy={`ai-time-${kind}`} value={settings.timeLimits[kind]} onChange={(seconds) => update({ timeLimits: { ...settings.timeLimits, [kind]: seconds } })}
                    options={TIME_LIMITS.map((seconds) => ({ value: seconds as number, label: `${seconds} s` }))} /></div>
              ))}
            </div>
          )}
        </Section>

        <Section open title={t('aiSectionPlay')}>
          <div className="ai-form">
            {!adding && <div className="field-group ai-wide"><LabelWithTip id="ai-rules-label" label={t('aiRules')} tip={t('aiRulesHint')} />
              <Select labelledBy="ai-rules-label" value={settings.rules} onChange={(rules: PromptRules) => update({ rules })}
                options={[{ value: 'auto', label: t('aiRulesAuto') }, ...ROOM_PRESET_IDS.map((id) => ({ value: id, label: t(ROOM_PRESET_LABELS[id]) })),
                  { value: 'none', label: t('aiRulesNone') }] as { value: PromptRules; label: string }[]} /></div>}
            <div className="ai-wide"><Chips label={t('aiDeliveries')} labelId="ai-answering-label" tip={t('aiDeliveriesHint')} value={settings.answering}
              options={PROMPT_ANSWERING.map((entry) => ({ value: entry, label: t(ANSWERING_LABELS[entry]) }))} onChange={setAnswering} /></div>
            {settings.answering === 'mix' && (
              <div className="field-group ai-wide"><span id="ai-delivery-label">{t('aiAnsweringMixWhich')}</span>
                <div className="ai-chips" role="group" aria-labelledby="ai-delivery-label">
                  {PROMPT_DELIVERIES.map((delivery) => (
                    <button key={delivery} type="button" className={`ai-chip ${settings.deliveries.includes(delivery) ? 'active' : ''}`} aria-pressed={settings.deliveries.includes(delivery)} onClick={() => toggleDelivery(delivery)}>{t(DELIVERY_LABELS[delivery])}</button>
                  ))}
                </div></div>
            )}
            {settings.answering === 'mix' && settings.deliveries.length > 0 && (
              <div className="ai-wide"><Chips label={t('aiDeliveryShare')} labelId="ai-share-label" value={settings.deliveryShare}
                options={DELIVERY_SHARES.map((share) => ({ value: share, label: `${share}%` }))} onChange={(deliveryShare) => update({ deliveryShare })} /></div>
            )}
          </div>
        </Section>

        <Section title={t('aiSectionMedia')} summary={[t(MEDIA_LABELS[settings.media]), settings.musicClips ? t('aiMusicClips') : '', settings.media !== 'none' && settings.links.length ? t('aiLinksCount', { count: settings.links.length }) : ''].filter(Boolean).join(' · ')}>
          <Chips label={t('aiMedia')} labelId="ai-media-label" tip={t('aiMediaHint')} value={settings.media}
            options={PROMPT_MEDIA.map((entry) => ({ value: entry, label: t(MEDIA_LABELS[entry]) }))}
            onChange={(media) => update({ media, ...(media === 'none' ? { musicClips: false } : {}) })} />
          <CheckRow card checked={settings.musicClips} onChange={(musicClips) => update({ musicClips, ...(musicClips && settings.media === 'none' ? { media: 'find' as const } : {}) })} label={t('aiMusicClips')} tip={t('aiMusicClipsHint')} />
          {settings.media !== 'none' && <div className="ai-links field-group">
            <LabelWithTip id="ai-links-label" label={t('aiLinks')} tip={t('aiLinksHint')} />
            {settings.links.map((link, index) => (
              <div key={index} className="ai-link-row">
                <input value={link.url} aria-label={t('aiLinkUrl', { number: index + 1 })} placeholder="https://" maxLength={500} aria-invalid={linkProblem(link.url)} onChange={(event) => setLink(index, { url: event.target.value })} />
                <input value={link.note} aria-label={t('aiLinkNote', { number: index + 1 })} placeholder={t('aiLinkNotePlaceholder')} maxLength={120} onChange={(event) => setLink(index, { note: event.target.value })} />
                <button type="button" className="icon-button" aria-label={t('aiLinkRemove', { number: index + 1 })} onClick={() => update({ links: settings.links.filter((_, i) => i !== index) })}><Icon name="close" /></button>
                {linkProblem(link.url) && <small className="form-error ai-link-error">{t('aiLinkHttps')}</small>}
              </div>
            ))}
            <div className="button-row">
              <button type="button" className="button button-quiet" disabled={settings.links.length >= LINKS_MAX} onClick={() => update({ links: [...settings.links, { url: '', note: '' }] })}><Icon name="add" /> {t('aiAddLink')}</button>
            </div>
          </div>}
        </Section>

        <Section title={t('aiSectionStyle')} summary={styleSummary || t('aiAuto')}>
          <Chips label={t('aiTone')} labelId="ai-tone-label" value={settings.tone} options={PROMPT_TONES.map((tone) => ({ value: tone, label: t(TONE_LABELS[tone]) }))} onChange={(tone) => update({ tone })} />
          {!adding && <div className="ai-wide">
            <CheckRow card checked={!settings.customLook} onChange={(auto) => update({ customLook: !auto })} label={t('aiLookAuto')} tip={t('aiLookAutoHint')} />
          </div>}
          {!adding && settings.customLook && (
            <div className="ai-wide"><QuizAppearancePicker icon={settings.icon} color={settings.color} locale={locale} t={t}
              onIcon={(icon) => update({ icon })} onColor={(color) => update({ color })} /></div>
          )}
          <div className="ai-form">
            {!adding && <label className="ai-wide">{t('aiQuizTitle')}
              <input value={settings.title} maxLength={70} onChange={(event) => update({ title: event.target.value })} placeholder={t('aiQuizTitlePlaceholder')} />
            </label>}
            <label className="ai-wide">{t('aiAvoid')}
              <input value={settings.avoid} maxLength={300} onChange={(event) => update({ avoid: event.target.value })} placeholder={t('aiAvoidPlaceholder')} />
            </label>
            <label className="ai-wide">{t('aiNotes')}
              <textarea value={settings.notes} maxLength={1000} rows={3} onChange={(event) => update({ notes: event.target.value })} placeholder={t('aiNotesPlaceholder')} />
            </label>
          </div>
        </Section>

        <Section title={t('aiSectionPrompt')} summary={`${settings.promptLanguage === 'app' ? t('aiPromptLangApp') : LANGUAGE_NAMES[settings.promptLanguage]}${settings.includeFormat ? '' : ` · ${t('aiShort')}`}`}>
          <Chips label={t('aiPromptLanguage')} labelId="ai-promptlang-label" tip={t('aiPromptLanguageHint')} value={settings.promptLanguage}
            options={[{ value: 'app', label: t('aiPromptLangApp') }, { value: 'en', label: 'English' }, { value: 'pl', label: 'Polski' }]} onChange={(promptLanguage) => update({ promptLanguage })} />
          <CheckRow card checked={settings.includeFormat} onChange={(includeFormat) => update({ includeFormat })} label={t('aiIncludeFormat')} tip={t('aiIncludeFormatHint')} />
          <div className="button-row">
            <button type="button" className="button button-quiet" onClick={() => { setSettings(defaultSettings()); onEdited(null); }}><Icon name="undo" /> {t('aiResetAll')}</button>
          </div>
        </Section>
      </div>

      <aside className="ai-prompt" aria-label={t('aiPromptTitle')}>
        <div className="ai-prompt-head"><h2>{t('aiPromptTitle')}</h2>
          <a className="text-button" href={docsUrl(locale === 'pl' ? 'pl/ai/' : 'ai/')} target="_blank" rel="noopener noreferrer">{t('aiDocsLink')} <Icon name="arrowOutward" /></a></div>
        <textarea className="ai-prompt-text" value={prompt} aria-label={t('aiPromptTitle')} rows={16} spellCheck={false}
          onChange={(event) => onEdited(event.target.value === generated ? null : event.target.value)} />
        <div className="ai-prompt-meta">
          <small>{t('aiPromptSize', { chars: prompt.length })}</small>
          {edited !== null && <span className="ai-edited" role="status">{t('aiPromptEdited')} <button type="button" className="text-button" onClick={() => onEdited(null)}>{t('aiPromptRestore')}</button></span>}
        </div>
        <div className="button-row">
          <button className="button button-primary" onClick={copyPrompt}><Icon name="contentCopy" /> {t('aiCopyPrompt')}</button>
          <button className="button button-quiet" onClick={onNext}>{t('aiNextStep')} <Icon name="arrowForward" /></button>
        </div>
        {settings.media === 'find' && <small className="ai-search-note">{t('aiTurnSearchOn')}</small>}
        <div className="ai-assistants">
          <small>{t('aiOpenIn')}</small>
          {ASSISTANTS.map((assistant) => (
            <a key={assistant.name} className="button button-quiet" href={assistant.url} target="_blank" rel="noopener noreferrer">{assistant.name} <Icon name="arrowOutward" /></a>
          ))}
        </div>
      </aside>
    </div>
  );
}
