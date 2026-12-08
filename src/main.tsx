import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import './editor.css';
import './player.css';
import './host-screens.css';
import './host-confirm.css';
import './question-types.css';
import './library.css';
import './ui/icons.css';
import './topbar.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
