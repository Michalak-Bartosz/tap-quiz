import { formatRateLimitDuration } from './i18n';
import { LanguageToggle } from './components/LanguageToggle';
import { useAppModel } from './app/useAppModel';
import { AnsweringScreen } from './screens/AnsweringScreen';
import { EditorScreen } from './screens/EditorScreen';
import { HostPodiumScreen } from './screens/HostPodiumScreen';
import { HostRoomScreen } from './screens/HostRoomScreen';
import { JoinScreen } from './screens/JoinScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { PlayerLobbyScreen } from './screens/PlayerLobbyScreen';
import { PlayerPodiumScreen } from './screens/PlayerPodiumScreen';
import { PlayerResultScreen } from './screens/PlayerResultScreen';
import { SetupScreen } from './screens/SetupScreen';
import { Icon } from './ui/Icon';

function App() {
  const app = useAppModel();
  const {
    currentQuestion,
    hapticsEnabled,
    hostRuntime,
    isPeerRateLimited,
    isPlayerScreen,
    joinRoomId,
    locale,
    notice,
    peerRateLimitRemainingSeconds,
    screen,
    setHapticsEnabled,
    setLocale,
    setNotice,
    setScreen,
    setTheme,
    snapshot,
    t,
    theme
  } = app;

  return (
    <div className={`app-shell ${isPlayerScreen ? 'player-shell' : ''} ${screen === 'playerLobby' ? 'player-lobby-shell' : ''}`}>
      <header className="topbar">
        <button className="brand" onClick={() => {
          if (!hostRuntime && (!isPlayerScreen || screen === 'join')) setScreen(joinRoomId ? 'join' : 'library');
        }} aria-label={t('tapquizHome')}>
          <span className="brand-mark">T</span>
          <span><strong>TapQuiz</strong><small>{t('playTogether')}</small></span>
        </button>
        <div className="topbar-actions">
          <LanguageToggle locale={locale} label={t('language')} onChange={setLocale} />
          <button className="theme-toggle haptics-toggle" aria-pressed={hapticsEnabled} aria-label={t('haptics')}
            onClick={() => setHapticsEnabled((enabled) => !enabled)}><Icon name="bolt" /> <span>{t('haptics')}</span></button>
          <button className="theme-toggle" aria-pressed={theme === 'dark'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={t(theme === 'light' ? 'switchToDark' : 'switchToLight')}>
            <Icon name={theme === 'light' ? 'moon' : 'sun'} /> <span>{theme === 'light' ? t('dark') : t('light')}</span>
          </button>
        </div>
      </header>

      {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')} aria-label={t('dismiss')}><Icon name="close" /></button></div>}
      {isPeerRateLimited && peerRateLimitRemainingSeconds > 0 && (
        <div className="peer-rate-limit-banner" role="status" aria-live="off">
          <Icon name="timer" size="1.6em" />
          <div>
            <strong>{t('peerRateLimitTitle')}</strong>
            <p>{t('peerRateLimitMessage', {
              time: formatRateLimitDuration(peerRateLimitRemainingSeconds, locale),
            })}</p>
          </div>
        </div>
      )}

      {screen === 'library' && <LibraryScreen app={app} />}

      {screen === 'editor' && <EditorScreen app={app} />}

      {screen === 'setup' && <SetupScreen app={app} />}

      {(screen === 'lobby' || screen === 'question' || screen === 'summary') && snapshot && !('self' in snapshot) && <HostRoomScreen app={app} snapshot={snapshot}/>}

      {screen === 'podium' && snapshot && !('self' in snapshot) && <HostPodiumScreen app={app} snapshot={snapshot}/>}

      {screen === 'join' && <JoinScreen app={app} />}

      {screen === 'playerLobby' && snapshot && 'self' in snapshot && <PlayerLobbyScreen app={app} snapshot={snapshot}/>}

      {screen === 'answering' && snapshot && 'self' in snapshot && currentQuestion && <AnsweringScreen app={app} snapshot={snapshot} currentQuestion={currentQuestion}/>}

      {screen === 'playerResult' && snapshot && 'self' in snapshot && currentQuestion && <PlayerResultScreen app={app} snapshot={snapshot} currentQuestion={currentQuestion}/>}

      {screen === 'playerPodium' && snapshot && 'self' in snapshot && <PlayerPodiumScreen app={app} snapshot={snapshot}/>}
    </div>
  );
}

export default App;
