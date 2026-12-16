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
import './styles/index.css';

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
