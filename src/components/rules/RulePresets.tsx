import { useState } from 'react';
import { deleteSavedPreset, MAX_SAVED_PRESETS, PRESET_NAME_MAX_LENGTH, presetPushedOutBy, readSavedPresets, savePreset, type SavedPreset } from '../../app/customPresets';
import type { RoomOptions } from '../../game/roomOptions';
import { applyRulesIn, matchingPresetIn, presetIdsFor, sameRulesIn, type RulesMode } from '../../game/ruleScope';
import { keepingAccess, ROOM_PRESET_LABELS, ROOM_PRESETS } from '../../game/rulePresets';
import { ConfirmDialog } from '../../ui/notify';
import type { RulesTranslate } from './types';

/** The ready-made and saved sets of rules of a mode, the one-line summary and the form that saves the current rules. */
export function RulePresets({ mode, options, timed, summary, note, onChange, t }: {
  mode: RulesMode; options: RoomOptions; timed: boolean; summary: string | null; note: string | null;
  onChange: (options: RoomOptions, timed?: boolean) => void; t: RulesTranslate;
}) {
  const [saved, setSaved] = useState<SavedPreset[]>(readSavedPresets);
  const [naming, setNaming] = useState<string | null>(null);
  const [pushedOut, setPushedOut] = useState<SavedPreset | null>(null);
  const savedMatch = timed ? saved.find((entry) => sameRulesIn(mode, entry.options, options)) : undefined;
  const preset = savedMatch ? null : matchingPresetIn(mode, options, timed);
  // A ready-made set with the Host's own limit or approval is still worth saving under a name.
  const readyMade = preset !== null && sameRulesIn(mode, options, ROOM_PRESETS[preset]);
  // A solo run keeps its own countdown choice: presets turn it on, saved sets (made of Room rules) leave it alone.
  const choose = (chosen: RoomOptions, fromPreset: boolean) => onChange(applyRulesIn(mode, options, chosen), fromPreset && mode === 'solo' ? true : undefined);
  // A full list loses its oldest set: the Host agrees to that one by name (another tab may have changed which it is).
  const save = (name: string, agreed?: string) => {
    const oldest = presetPushedOutBy(name);
    if (oldest && oldest.id !== agreed) { setPushedOut(oldest); return; }
    setSaved(savePreset(name, options));
    setNaming(null);
    setPushedOut(null);
  };
  return (
    <>
      <div className="room-presets" role="group" aria-label={t('roomOptionsPresets')}>
        <span className="field-caption">{t('roomOptionsPresets')}</span>
        {presetIdsFor(mode).map((presetId) => (
          <button key={presetId} type="button" className={`chip ${preset === presetId ? 'active' : ''}`} aria-pressed={preset === presetId}
            onClick={() => choose(keepingAccess(ROOM_PRESETS[presetId], options), true)}>{t(ROOM_PRESET_LABELS[presetId])}</button>
        ))}
      </div>
      {note && <p className="small-note suggested-rules-note">{note}</p>}
      {saved.length > 0 && (
        <div className="room-presets" role="group" aria-label={t('customPresets')}>
          <span className="field-caption">{t('customPresets')}</span>
          {saved.map((entry) => (
            <span key={entry.id} className="saved-preset">
              <button type="button" className={`chip ${savedMatch?.id === entry.id ? 'active' : ''}`} aria-pressed={savedMatch?.id === entry.id} onClick={() => choose(entry.options, false)}>{entry.name}</button>
              <button type="button" className="saved-preset-delete" aria-label={t('deleteSavedRules', { name: entry.name })} onClick={() => setSaved(deleteSavedPreset(entry.id))}>×</button>
            </span>
          ))}
        </div>
      )}
      {summary && <p className="rules-summary" role="status" data-preset={preset ?? 'custom'}><strong>{t('rulesInForce')}</strong> {summary}</p>}
      {timed && !readyMade && !savedMatch && (naming === null
        ? <button type="button" className="text-button save-rules" onClick={() => setNaming('')}>{t('saveRules')}</button>
        : (
          <form className="save-rules-form" onSubmit={(event) => { event.preventDefault(); save(naming); }}>
            <input value={naming} maxLength={PRESET_NAME_MAX_LENGTH} onChange={(event) => setNaming(event.target.value)} placeholder={t('saveRulesName')} aria-label={t('saveRulesName')} autoFocus />
            <button type="submit" className="button button-quiet" disabled={naming.trim() === ''}>{t('saveRulesConfirm')}</button>
          </form>
        ))}
      {pushedOut && naming !== null && (
        <ConfirmDialog tone="danger" title={t('replaceOldestRulesTitle')} body={t('replaceOldestRulesBody', { max: MAX_SAVED_PRESETS, name: naming.trim(), oldest: pushedOut.name })}
          cancelLabel={t('confirmCancel')} confirmLabel={t('replaceOldestRulesConfirm')} onConfirm={() => save(naming, pushedOut.id)} onCancel={() => setPushedOut(null)} />
      )}
    </>
  );
}
