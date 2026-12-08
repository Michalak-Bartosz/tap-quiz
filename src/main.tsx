import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import './editor.css';
import './player.css';
import './host.css';
import './confirm-banner.css';
import './question-types.css';
import './free-answer.css';
import './library.css';
import './ui/icons.css';
import './topbar.css';
import './quiz-art.css';
import './pwa.css';
import './results-export.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
