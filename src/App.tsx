import { titleKeyFor } from './app/screenTitle';
import { usePracticeQuestionOpen } from './ui/notify/questionOpen';
import { Suspense, useEffect, useRef } from 'react';
import { lazyScreen } from './chunks/lazyScreen';
import { builtinCopy } from './chunks/builtinCopy';
import { ChunkErrorBoundary } from './chunks/ChunkErrorBoundary';
import { LanguageToggle } from './components/LanguageToggle';
import { useAppModel } from './app/useAppModel';
import { JoinScreen } from './screens/JoinScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { Icon } from './ui/Icon';
import { ActionMenu } from './ui/ActionMenu';
import { useMediaQuery } from './app/useMediaQuery';
import { ToastViewport, useNotify, useStickyToast } from './ui/notify';
import { onImageStoreProblem } from './app/imageStore';
import { ScreenSkeleton } from './ui/Skeleton';
import { useLiveAnnouncements } from './a11y/useLiveAnnouncements';
import { usePwa } from './pwa/usePwa';
import { BACK_EXIT_BUTTON, useBackButton } from './app/useBackButton';
import { dismissTopOverlay } from './ui/overlayStack';
import { useScrollToTop } from './ui/useScrollToTop';
import { focusScreenHeading, useKeepFocus } from './a11y/keepFocus';

const EditorScreen = lazyScreen(() => import('./screens/EditorScreen'), 'EditorScreen');
const HostRoomScreen = lazyScreen(() => import('./screens/HostRoomScreen'), 'HostRoomScreen');
const HostPodiumScreen = lazyScreen(() => import('./screens/HostPodiumScreen'), 'HostPodiumScreen');
const SetupScreen = lazyScreen(() => import('./screens/SetupScreen'), 'SetupScreen');
const PlayerLobbyScreen = lazyScreen(() => import('./screens/PlayerLobbyScreen'), 'PlayerLobbyScreen');
const AnsweringScreen = lazyScreen(() => import('./screens/AnsweringScreen'), 'AnsweringScreen');
const PlayerResultScreen = lazyScreen(() => import('./screens/PlayerResultScreen'), 'PlayerResultScreen');
const PlayerPodiumScreen = lazyScreen(() => import('./screens/PlayerPodiumScreen'), 'PlayerPodiumScreen');
const PracticeScreen = lazyScreen(() => import('./practice/PracticeScreen'), 'PracticeScreen');

/** Fetches the Host room chunks in the background so entering a room never waits on the network. */
function preloadHostScreens() {
  SetupScreen.preload();
  HostRoomScreen.preload();
  HostPodiumScreen.preload();
}

/** The Player's in-room screens: fetched while the join form is open, so the first question never waits on the network. */
function preloadPlayerScreens() {
  PlayerLobbyScreen.preload();
  AnsweringScreen.preload();
  PlayerResultScreen.preload();
  PlayerPodiumScreen.preload();
}

function App() {
  const app = useAppModel();
  const compactBar = useMediaQuery('(max-width: 35rem)');
  const pwa = usePwa();
  const {
    currentQuestion,
    hapticsEnabled,
    hostRuntime,
    isPlayerScreen,
    joinRoomId,
    leaveEditor,
    locale,
    screen,
    projectorMode,
    setProjectorMode,
    setHapticsEnabled,
    setSoundEnabled,
    soundEnabled,
    setLocale,
    localeFailure,
    setScreen,
    setTheme,
    snapshot,
    t,
    theme
  } = app;

  // Projector mode (large text, high contrast) is a Host-display setting: it applies only on the Host's own screens.
  const isHostScreen = screen === 'lobby' || screen === 'question' || screen === 'summary' || screen === 'podium';
  useEffect(() => {
    if (projectorMode && isHostScreen) document.documentElement.dataset.projector = 'on';
    else delete document.documentElement.dataset.projector;
    return () => { delete document.documentElement.dataset.projector; };
  }, [projectorMode, isHostScreen]);

  // The tab title names the screen (WCAG 2.4.2), so a screen reader and the tab strip say where the Room is.
  const pageTitle = `${t(titleKeyFor(screen, snapshot?.phase))} · TapQuiz`;
  useEffect(() => { if (document.title !== pageTitle) document.title = pageTitle; }, [pageTitle]);

  useKeepFocus();

  // A screen change removes the button that had focus, which drops keyboard and screen-reader users back at
  // the top of the page. Move focus to the new screen's heading, unless something already holds it.
  const focusKey = `${screen}|${snapshot?.phase ?? ''}|${snapshot?.questionIndex ?? ''}`;
  void useScrollToTop; // TEMP diagnostic: iPhone slider drag
  const firstFocusKey = useRef(focusKey);
  useEffect(() => {
    if (firstFocusKey.current === focusKey) return;
    firstFocusKey.current = '';
    const focusHeading = () => {
      const active = document.activeElement;
      // Suspense hides (not unmounts) the old screen while a lazy one loads, so a hidden control does not count as holding focus.
      if (active && active !== document.body && active.isConnected && active.checkVisibility()) return true;
      return focusScreenHeading();
    };
    if (focusHeading()) return;
    // A lazily loaded screen may not have rendered yet: wait for its heading instead of giving up.
    const observer = new MutationObserver(() => { if (focusHeading()) observer.disconnect(); });
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = window.setTimeout(() => observer.disconnect(), 5000);
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [focusKey]);

  useEffect(() => {
    if (screen === 'library' || screen === 'setup') preloadHostScreens();
    if (screen === 'join') preloadPlayerScreens();
  }, [screen]);

  const announcement = useLiveAnnouncements(snapshot, !!snapshot && !('self' in snapshot), t, app.clockOffsetRef);
  const notify = useNotify();
  // A language table that would not load: a built-in message (the table is the thing that failed).
  useEffect(() => { if (localeFailure) notify.show({ message: builtinCopy('localeFailed', locale), tone: 'error' }); }, [localeFailure, locale, notify]);
  useBackButton({
    screen, setScreen, leaveEditor,
    onBlocked: () => {
      const button = BACK_EXIT_BUTTON[screen];
      notify.show({ id: 'back-blocked', tone: 'info', message: button ? t('backBlocked', { button: t(button) }) : t('backBlockedAnswering') });
    }
  });

  // A new version is offered, never forced: reloading mid-game would drop the Room. The offer waits while a game runs or
  // a Practice question is open: a toast there would swallow taps or cover "Leave Room" on a small screen. It appears
  // on the next screen outside the game.
  const practiceQuestionOpen = usePracticeQuestionOpen();
  const busy = screen === 'playerLobby' || screen === 'answering' || screen === 'playerResult' || screen === 'question' || screen === 'summary' || (screen === 'practice' && practiceQuestionOpen);
  useStickyToast('pwa-update', pwa.updateReady && !busy ? {
    tone: 'info',
    message: t('updateAvailable'),
    action: { label: t('updateReload'), onClick: pwa.applyUpdate },
    onDismiss: pwa.dismissUpdate
  } : null);

  // Pictures that could not go to the browser's picture store: said once per kind, quietly.
  useEffect(() => onImageStoreProblem((problem) => {
    if (problem === 'inline') notify.show({ id: 'images-inline', tone: 'warning', message: t('imagesKeptInline') });
    else notify.show({ id: 'images-unsaved', tone: 'error', message: t('imagesNotSaved') });
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`app-shell ${isPlayerScreen ? 'player-shell' : ''} ${screen === 'playerLobby' ? 'player-lobby-shell' : ''}`}>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>
      <header className="topbar">
        <button type="button" className="skip-link" onClick={() => {
          const main = document.querySelector<HTMLElement>('main');
          if (!main) return;
          main.setAttribute('tabindex', '-1');
          main.focus();
        }}>{t('skipToContent')}</button>
        <button className="brand" onClick={() => {
          // From the editor it is "Back to library": unsaved changes are asked about, never just left behind.
          if (screen === 'editor') leaveEditor();
          // In the middle of a Practice run it asks, as Back does; there is nothing to ask before or after one.
          else if (screen === 'practice' && dismissTopOverlay()) return;
          else if (!hostRuntime && (!isPlayerScreen || screen === 'join')) setScreen(joinRoomId ? 'join' : 'library');
        }} title={t('tapquizHome')}>
          <span className="brand-mark" aria-hidden="true">T</span>
          <span><strong>TapQuiz</strong><small>{t('playTogether')}</small></span>
        </button>
        <div className="topbar-actions">
          {pwa.canInstall && <button type="button" className="install-button" onClick={() => void pwa.install()} title={t('installApp')} aria-label={t('installApp')}><Icon name="download" /><span>{t('installApp')}</span></button>}
          <LanguageToggle locale={locale} label={t('language')} onChange={setLocale} />
          {compactBar ? (
            <ActionMenu className="topbar-icon-button" triggerIcon="tune" label={t('soundAndHaptics')} items={[
              { label: t('sound'), icon: soundEnabled ? 'volumeUp' : 'volumeOff', checked: soundEnabled, onSelect: () => setSoundEnabled((enabled) => !enabled) },
              { label: t('haptics'), icon: 'vibration', checked: hapticsEnabled, onSelect: () => setHapticsEnabled((enabled) => !enabled) },
              ...(isHostScreen ? [{ label: t('projectorMode'), icon: 'tv' as const, checked: projectorMode, onSelect: () => setProjectorMode((on) => !on) }] : []),
            ]} />
          ) : (<>
            <button type="button" className="topbar-icon-button haptics-toggle" aria-pressed={hapticsEnabled} aria-label={t('haptics')} title={t('haptics')}
            onClick={() => setHapticsEnabled((enabled) => !enabled)}><Icon name="vibration" /></button>
            <button type="button" className="topbar-icon-button sound-toggle" aria-pressed={soundEnabled} aria-label={t('sound')} title={t('sound')}
            onClick={() => setSoundEnabled((enabled) => !enabled)}><Icon name={soundEnabled ? 'volumeUp' : 'volumeOff'} /></button>
          </>)}
          {isHostScreen && !compactBar && (
            <button type="button" className="topbar-icon-button projector-toggle" aria-pressed={projectorMode} aria-label={t('projectorMode')} title={t('projectorModeHint')}
              onClick={() => setProjectorMode((on) => !on)}><Icon name="tv" /></button>
          )}
          <button type="button" className="topbar-icon-button theme-toggle" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            aria-label={t(theme === 'light' ? 'switchToDark' : 'switchToLight')} title={t(theme === 'light' ? 'switchToDark' : 'switchToLight')}>
            <Icon name={theme === 'light' ? 'moon' : 'sun'} />
          </button>
        </div>
      </header>

      <ToastViewport dismissLabel={t('dismiss')} />

      <ChunkErrorBoundary resetKey={screen}>
      <Suspense fallback={<ScreenSkeleton label={t('loading')} />}>
      {screen === 'library' && <LibraryScreen app={app} />}


      {screen === 'editor' && <EditorScreen app={app} />}

      {screen === 'setup' && <SetupScreen app={app} />}

      {(screen === 'lobby' || screen === 'question' || screen === 'summary') && snapshot && !('self' in snapshot) && <HostRoomScreen app={app} snapshot={snapshot}/>}

      {screen === 'podium' && snapshot && !('self' in snapshot) && <HostPodiumScreen app={app} snapshot={snapshot}/>}

      {screen === 'practice' && app.practiceQuiz && <PracticeScreen app={app} quiz={app.practiceQuiz} />}

      {screen === 'join' && <JoinScreen app={app} />}

      {screen === 'playerLobby' && snapshot && 'self' in snapshot && <PlayerLobbyScreen app={app} snapshot={snapshot}/>}

      {screen === 'answering' && snapshot && 'self' in snapshot && currentQuestion && <AnsweringScreen key={`${snapshot.game ?? 0}:${snapshot.questionIndex}`} app={app} snapshot={snapshot} currentQuestion={currentQuestion}/>}

      {screen === 'playerResult' && snapshot && 'self' in snapshot && currentQuestion && <PlayerResultScreen app={app} snapshot={snapshot} currentQuestion={currentQuestion}/>}

      {screen === 'playerPodium' && snapshot && 'self' in snapshot && <PlayerPodiumScreen app={app} snapshot={snapshot}/>}
      </Suspense>
      </ChunkErrorBoundary>
    </div>
  );
}

export default App;
