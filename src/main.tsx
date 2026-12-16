import './app/installStorage';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { JudgeApp } from './judge/JudgeApp';
import { readJudgeLink } from './judge/useJudgeRoom';
import { NotifyProvider } from './ui/notify';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/styles.css';
import './styles/brand.css';
import './styles/player.css';
import './styles/host.css';
import './styles/auto-end.css';
import './styles/buzzer.css';
import './styles/judge.css';
import './styles/lives.css';
import './styles/nominate.css';
import './styles/host-players.css';
import './styles/host-lobby.css';
import './styles/host-reveal.css';
import './styles/host-media-layout.css';
import './styles/host-fit.css';
import './styles/practice-media.css';
import './styles/host-results-polish.css';
import './styles/join.css';
import './styles/question-types.css';
import './styles/free-answer.css';
import './styles/long-text.css';
import './styles/library.css';
import './styles/library-search.css';
import './ui/icons.css';
import './ui/forms.css';
import './ui/chips.css';
import './ui/check-row.css';
import './ui/info-tip.css';
import './ui/radio-cards.css';
import './ui/typography.css';
import './styles/topbar.css';
import './styles/quiz-art.css';
import './editor/studio.css';
import './editor/sidebar.css';
import './editor/form.css';
import './editor/translations.css';
import './editor/preview.css';
import './editor/free-answer-editor.css';
import './styles/pwa.css';
import './styles/results-export.css';
import './styles/room-options.css';
import './styles/quiz-stats.css';
import './practice/practice.css';
import './editor/ai/ai-quiz.css';
import './editor/ai/ai-builder.css';
import './editor/ai/ai-sheet.css';
import './ui/notify/notify.css';
import './ui/notify/toast-phone.css';
import './ui/notify/toast-host.css';
import './ui/states.css';
import './styles/effects.css';
import './styles/ux-final.css';
import './styles/team-select.css';
import './styles/room-long-text.css';
import './styles/answer-option.css';
import './styles/surfaces.css';
import './styles/layout.css';
import './styles/host-stage.css';
import './styles/host-lobby-polish.css';
import './styles/player-polish.css';
import './styles/library-polish.css';
import './editor/phone-polish.css';
import './styles/podium-polish.css';
import './styles/podium-sections.css';
import './styles/team-lobby.css';
import './practice/practice-polish.css';
import './practice/practice-feedback-fit.css';
import './styles/focus.css';
import './styles/forced-colors.css';
import './styles/player-phone.css';
import './styles/small-screens.css';
import './styles/motion.css';
import './styles/entrance.css';
import './styles/projector.css';
import './styles/touch-targets.css';
import './styles/touch-targets-media.css';
import './styles/landscape-short.css';
import './styles/display-sizes.css';
import './styles/practice-fit.css';
import './styles/reduced-motion.css';
import { installAudioUnlock } from './audio/sfx';
import { preloadStoredImages } from './app/imageStore';
import { initLibrary } from './app/libraryStore';

installAudioUnlock();
// A link with the judge's secret opens the judge's phone page instead of the app.
const judgeLink = readJudgeLink();

void preloadStoredImages().then(() => initLibrary()).then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <NotifyProvider>
        {judgeLink ? <JudgeApp link={judgeLink} /> : <App />}
      </NotifyProvider>
    </React.StrictMode>,
  );
});
