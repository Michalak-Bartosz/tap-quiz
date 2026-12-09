import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { NotifyProvider } from './ui/notify';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/styles.css';
import './styles/brand.css';
import './styles/player.css';
import './styles/host.css';
import './styles/auto-end.css';
import './styles/host-players.css';
import './styles/host-lobby.css';
import './styles/host-tv.css';
import './styles/host-reveal.css';
import './styles/host-media-layout.css';
import './styles/join-form.css';
import './styles/question-types.css';
import './styles/free-answer.css';
import './styles/long-text.css';
import './styles/library.css';
import './styles/library-search.css';
import './ui/icons.css';
import './ui/forms.css';
import './styles/topbar.css';
import './styles/quiz-art.css';
import './editor/studio.css';
import './editor/sidebar.css';
import './editor/form.css';
import './editor/translations.css';
import './editor/preview.css';
import './editor/free-answer-editor.css';
import './styles/pwa.css';
import './styles/polish.css';
import './styles/results-export.css';
import './styles/room-options.css';
import './styles/quiz-stats.css';
import './practice/practice.css';
import './ai/ai-quiz.css';
import './ui/notify/notify.css';
import './styles/effects.css';
import './styles/ux-final.css';
import './styles/answer-option.css';
import './styles/focus.css';
import './styles/player-fixes.css';
import './styles/result-fit.css';
import './styles/order-answer-fit.css';
import './styles/player-mobile.css';
import './styles/touch-targets.css';
import './styles/narrow-topbar.css';
import { installAudioUnlock } from './audio/sfx';
import { preloadStoredImages } from './app/imageStore';
import { initLibrary } from './app/libraryStore';

installAudioUnlock();

void preloadStoredImages().then(() => initLibrary()).then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <NotifyProvider>
        <App />
      </NotifyProvider>
    </React.StrictMode>,
  );
});
