import './app/installStorage';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { JudgeApp } from './judge/JudgeApp';
import { readJudgeLink } from './judge/useJudgeRoom';
import { NotifyProvider } from './ui/notify';
import { installAudioUnlock } from './audio/sfx';
import { preloadStoredImages } from './app/imageStore';
import { initLibrary } from './app/libraryStore';
import { readSettings } from './app/storage';
import { getBrowserLocale, loadLocale } from './i18n';
import './styles/index.css';

installAudioUnlock();
// A Room link goes straight to connecting: fetch the connection code while the library loads and the first screen renders.
if (new URLSearchParams(window.location.search).has('join')) void import('./net/p2p');
// A link with the judge's secret opens the judge's phone page instead of the app.
const judgeLink = readJudgeLink();

// The visitor's language table loads next to the library, so the first screen renders in the right language.
const startup = [loadLocale(readSettings().locale ?? getBrowserLocale()), preloadStoredImages().then(() => initLibrary())];
void Promise.all(startup).then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <NotifyProvider>
        {judgeLink ? <JudgeApp link={judgeLink} /> : <App />}
      </NotifyProvider>
    </React.StrictMode>,
  );
});
