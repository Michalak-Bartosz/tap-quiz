import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { NotifyProvider } from './ui/notify';
import './styles.css';
import './brand.css';
import './player.css';
import './host.css';
import './host-players.css';
import './join-form.css';
import './question-types.css';
import './free-answer.css';
import './library.css';
import './ui/icons.css';
import './ui/forms.css';
import './topbar.css';
import './quiz-art.css';
import './editor/studio.css';
import './editor/sidebar.css';
import './editor/form.css';
import './editor/translations.css';
import './editor/preview.css';
import './editor/free-answer-editor.css';
import './pwa.css';
import './polish.css';
import './results-export.css';
import './room-options.css';
import './quiz-stats.css';
import './practice/practice.css';
import './ai/ai-quiz.css';
import './ui/notify/notify.css';
import './effects.css';
import './ux-final.css';
import { installAudioUnlock } from './audio/sfx';

installAudioUnlock();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <NotifyProvider>
      <App />
    </NotifyProvider>
  </React.StrictMode>,
);
