import { useCallback, useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { mediaIsVideo } from './mediaKind';
import type { Question } from '../domain';
import { translate, type Locale, type TranslationKey } from '../i18n';
import { getUploadedMedia } from './media';
import { clipEndOf, clipSecondsOf, firstMinuteOf } from './mediaClip';
import { ImageStage } from './ImageStage';
import { callYouTubePlayer, loadSoundCloud, loadYouTubeApi, type YouTubePlayerInstance, type YouTubePlayerOptions } from './youtubeApi';
import { MediaClipBar, MediaFrame } from './MediaClipBar';
import { pressWithoutFocus, useClipShortcuts } from './useClipShortcuts';
import { YouTubeIdleControls } from './YouTubeIdleControls';
import { YouTubeStage } from './YouTubeStage';
import { createSessionPlayer, nextSession, sessionCount, YOUTUBE_SERVED_SEC, YOUTUBE_STREAM_ERROR } from './youtubeSessions';

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const REPLAY_GUARD_MS = 800;
/**
 * For about four seconds after every start, seek or buffering YouTube paints its title, buttons and links over the picture, even
 * with controls=0. They stay masked a little longer than that.
 */
const CHROME_MS = 4600;
/**
 * A clip that has not begun by now is probably behind an ad or a blocked autoplay, which only the bare embed can deal with.
 * YouTube offers "skip" after five seconds, so nothing is lost by waiting, and a normal load never shows the embed.
 */
const SLOW_START_MS = 5000;
/** A pre-roll ad plays from 0:00, so a clip that starts later is only really running once the player has reached it. */
const CLIP_ENTRY_SLACK_SEC = 1.5;

export function HostMediaPlayer({ question: asked, autoPlay = true, stopPlayback = false, held = false, warming = false, onClipStarted, onClipEnded, onReplay, onPlaybackEnd, onAdChange, clipCommand, cinemaKey = false, onImageActivate, imageWheelZoom = false, actions, locale }: {
  question: Question;
  locale: Locale;
  autoPlay?: boolean;
  stopPlayback?: boolean;
  /** The clip must not start by any route (button, key, native controls): the buzzer's auction is still open. */
  held?: boolean;
  /**
   * The question has not opened yet (its 3-2-1): the clip loads out of sight and a YouTube clip buffers its start, muted,
   * so it plays the moment the countdown ends.
   */
  warming?: boolean;
  /** `clipSeconds` is the length of the clip when it is known at the start (else undefined). */
  onClipStarted: (clipSeconds?: number) => void;
  onClipEnded?: () => void;
  /** Called when the Host restarts the clip, so the layout can go back to the big picture. */
  onReplay?: () => void;
  /** Every time the clip runs out, replays included; `onClipEnded` reports only the first. */
  onPlaybackEnd?: () => void;
  /** True while a YouTube ad (or any start that takes suspiciously long) is in front of the clip; Practice stops its clock then. */
  onAdChange?: (active: boolean) => void;
  /**
   * Buzzer rounds: after a wrong answer the clip starts over or goes on. Each new `id` is one command; the first value seen on
   * mount is not run.
   */
  clipCommand?: { id: number; mode: 'restart' | 'resume' };
  /** The Host screen has a cinema mode (F key); Practice has none, so its hint leaves F out. */
  cinemaKey?: boolean;
  /** A click or tap on the picture (Host and Practice switch cinema mode with it). */
  onImageActivate?: () => void;
  /** In cinema mode a plain wheel zooms the picture; otherwise only Ctrl/⌘ + wheel does, so the page still scrolls. */
  imageWheelZoom?: boolean;
  /** Extra buttons for the row under the clip (the Host's "skip"). */
  actions?: ReactNode;
}) {
  const t = (key: TranslationKey) => translate(locale, key);
  // Where YouTube gives only the first minute, the Host may play an earlier fragment of the same length instead.
  const [early, setEarly] = useState(false);
  const question = early ? firstMinuteOf(asked, YOUTUBE_SERVED_SEC) : asked;
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const clipEndedRef = useRef(false);
  // When the clip ended: a click or key that lands just after (the layout moves under the pointer, a remote key repeats) must not restart it.
  const clipEndedAtRef = useRef(0);
  // Callbacks and flags the embed's events read live. Parents often pass fresh arrow functions every render (Practice re-renders each
  // second while the clock runs); listing them as effect dependencies would tear the YouTube player down and rebuild it every time.
  const onClipStartedRef = useRef(onClipStarted);
  const onClipEndedRef = useRef(onClipEnded);
  const onPlaybackEndRef = useRef(onPlaybackEnd);
  const autoStartRef = useRef(false);
  // A press on a failed clip's button asks for the clip, even after the question stopped waiting for it.
  const [wanted, setWanted] = useState(false);
  const heldRef = useRef(held);
  heldRef.current = held;
  const warmingRef = useRef(warming);
  warmingRef.current = warming;
  // Ends the muted warm-up of the current YouTube embed; does nothing when there was none.
  const endWarmUpRef = useRef<() => void>(() => undefined);
  onClipStartedRef.current = onClipStarted;
  onClipEndedRef.current = onClipEnded;
  onPlaybackEndRef.current = onPlaybackEnd;
  const playsWhenOpen = wanted || (autoPlay && !stopPlayback);
  const playsWhenOpenRef = useRef(playsWhenOpen);
  playsWhenOpenRef.current = playsWhenOpen;
  const autoStart = playsWhenOpen && !warming;
  autoStartRef.current = autoStart;
  const [mediaUrl, setMediaUrl] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [mediaError, setMediaError] = useState('');
  // YouTube also reports passing faults as errors, so a clip that failed can be loaded again.
  const [attempt, setAttempt] = useState(0);
  // A cut clip moves to another YouTube session by itself and goes on from where it stopped.
  const [switches, setSwitches] = useState(0);
  const reachedRef = useRef<number | undefined>(undefined);
  const switchesRef = useRef(switches);
  switchesRef.current = switches;
  const [needsUserGesture, setNeedsUserGesture] = useState(false);
  const [youtubeReady, setYoutubeReady] = useState(false);
  const [youtubePlaying, setYoutubePlaying] = useState(false);
  const [youtubeStarted, setYoutubeStarted] = useState(false);
  // YouTube may put an ad in front of the clip. We never guess at it: a clip that does not start gets the bare, clickable
  // embed after a moment, and the Host can reveal or cover it by hand (`null` leaves it to the clip).
  const [reveal, setReveal] = useState<boolean | null>(null);
  const [slowStart, setSlowStart] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  // YouTube's own drawings are on the picture until the latest start, seek or buffering is `CHROME_MS` old.
  const [chromeRound, setChromeRound] = useState(1);
  const [clearRound, setClearRound] = useState(0);
  const stirChrome = useCallback(() => setChromeRound((round) => round + 1), []);
  const [clipEnded, setClipEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [rate, setRate] = useState(1);
  const [captions, setCaptions] = useState(false);
  const captionsRef = useRef(captions);
  captionsRef.current = captions;
  const finishClip = useCallback(() => {
    setClipEnded(true);
    clipEndedAtRef.current = Date.now();
    onPlaybackEndRef.current?.();
    if (clipEndedRef.current) return;
    clipEndedRef.current = true;
    onClipEndedRef.current?.();
  }, []);

  /** Takes the embed down and builds a new one. */
  const restartPlayer = useCallback(() => {
    setYoutubeReady(false);
    setYoutubePlaying(false);
    setYoutubeStarted(false);
    setAttempt((value) => value + 1);
  }, []);

  // A clip that cannot play has nothing to wait for: the answers and the clock must not hang on it. A question that has not
  // opened yet has no answer window to start.
  useEffect(() => { if (mediaError && !warming) onClipEndedRef.current?.(); }, [mediaError, warming]);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    clipEndedRef.current = false;
    setMediaUrl('');
    setMediaError('');
    setNeedsUserGesture(false);
    setYoutubeReady(false);
    setYoutubePlaying(false);
    setYoutubeStarted(false);
    setReveal(null);
    setAutoplayBlocked(false);
    setClipEnded(false);
    setRate(1);
    setCaptions(false);
    if (question.audioSourceType === 'upload' && question.uploadedMediaId) {
      void getUploadedMedia(question.uploadedMediaId).then((record) => {
        if (!active) return;
        if (!record) {
          setMediaError(t('uploadedMediaMissing'));
          return;
        }
        objectUrl = URL.createObjectURL(record.blob);
        setMimeType(record.mimeType);
        setMediaUrl(objectUrl);
      }).catch(() => {
        if (!active) return;
        setMediaError(t('uploadedMediaLoadError'));
      });
    } else if (question.audioSourceType === 'url' || question.audioSourceType === 'base64') {
      setMimeType(question.audioUrl?.match(/^data:([^;,]+)/)?.[1] ?? '');
      setMediaUrl(question.audioUrl ?? '');
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [question.audioSourceType, question.audioUrl, question.uploadedMediaId]);

  // A SoundCloud track plays through the same covered player as a YouTube clip heard only.
  const soundcloud = question.audioSourceType === 'soundcloud';
  const embedId = soundcloud ? question.audioUrl : question.audioSourceType === 'youtube' ? question.youtubeVideoId : undefined;
  const youtubeMode = soundcloud ? 'audio' : question.youtubeMode ?? 'both';

  useEffect(() => {
    if (!embedId || !containerRef.current) return;
    let disposed = false;
    let interval = 0;
    let shown = false;
    const from = reachedRef.current ?? question.audioStartSec;
    // The muted warm-up behind the 3-2-1; `keepMuted` is what the embed remembered before it.
    let warmUp: { keepMuted: boolean } | null = null;
    let lastState: number | undefined;
    const unmuteAfterWarmUp = () => {
      if (!warmUp?.keepMuted && question.youtubeMode !== 'video') callYouTubePlayer(playerRef.current, 'unMute');
    };
    const loadError = soundcloud ? 'soundcloudLoadError' : 'youtubeVideoLoadError';
    void (soundcloud ? loadSoundCloud() : loadYouTubeApi()).then((api) => {
      if (disposed || !containerRef.current) return;
      const clipEnd = clipEndOf(question);
      const clipIsRunning = () => {
        const player = playerRef.current;
        if (!player) return false;
        // Ads report PLAYING too; a clip that starts after 0:00 is only running once the player is near its start.
        if (from <= 2) return true;
        try {
          return player.getCurrentTime() >= from - CLIP_ENTRY_SLACK_SEC;
        } catch {
          return true;
        }
      };
      const onState = (data: number) => {
        if (heldRef.current && data === api.PlayerState.PLAYING) {
          callYouTubePlayer(playerRef.current, 'pauseVideo');
          return;
        }
        // Buffering in the middle of a clip is not a pause; only YouTube's drawings come back with it.
        if (data === api.PlayerState.BUFFERING) {
          stirChrome();
          return;
        }
        setYoutubePlaying(data === api.PlayerState.PLAYING);
        if (data !== api.PlayerState.PLAYING) {
          window.clearInterval(interval);
          interval = 0;
        }
        if (data === api.PlayerState.PLAYING) {
          stirChrome();
          if (question.youtubeMode === 'video') callYouTubePlayer(playerRef.current, 'mute');
          // YouTube turns subtitles on by its own settings, and they can spell out the answer.
          if (!captionsRef.current) callYouTubePlayer(playerRef.current, 'unloadModule', 'captions');
          window.clearInterval(interval);
          let begun = false;
          const begin = () => {
            begun = true;
            // The player revealed for an ad goes back under cover once the clip is reached; a clip from 0:00 cannot be told apart.
            if (!shown && from > CLIP_ENTRY_SLACK_SEC) setReveal(null);
            shown = true;
            setYoutubeStarted(true);
            setClipEnded(false);
            setWanted(false);
            let total: number | undefined;
            try { total = playerRef.current?.getDuration(); } catch { /* length unknown */ }
            onClipStartedRef.current(clipSecondsOf(question, total));
          };
          if (clipIsRunning()) begin();
          interval = window.setInterval(() => {
            const player = playerRef.current;
            if (!begun && clipIsRunning()) begin();
            if (begun && player) reachedRef.current = player.getCurrentTime();
            if (begun && clipEnd !== undefined && player && player.getCurrentTime() >= clipEnd) {
              player.pauseVideo();
              window.clearInterval(interval);
              interval = 0;
              finishClip();
            }
          }, 150);
        }
        if (data === api.PlayerState.ENDED) {
          window.clearInterval(interval);
          interval = 0;
          callYouTubePlayer(playerRef.current, 'pauseVideo');
          finishClip();
        }
      };
      endWarmUpRef.current = () => {
        if (!warmUp) return;
        unmuteAfterWarmUp();
        warmUp = null;
        setAutoplayBlocked(false);
        // A clip that ran on unheard (not settled in time) goes back; an ad in front of it is left alone.
        if (lastState === api.PlayerState.PLAYING && clipIsRunning()) callYouTubePlayer(playerRef.current, 'seekTo', from, true);
        if (!autoStartRef.current) return;
        callYouTubePlayer(playerRef.current, 'playVideo');
        // An embed that is already playing (an ad, a slow warm-up) reports no new state.
        if (lastState === api.PlayerState.PLAYING) onState(lastState);
      };
      const options: YouTubePlayerOptions = {
        videoId: embedId,
        playerVars: {
          start: Math.floor(from),
          ...(clipEnd !== undefined ? { end: Math.ceil(clipEnd) } : {}),
          playsinline: 1,
          // YouTube's own bar never auto-hides in a paused or covered embed, so the Host draws its own idle-hiding controls.
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          cc_load_policy: 0,
          cc_lang_pref: locale,
          hl: locale,
        },
        events: {
          onReady: () => {
            try {
              setMuted(playerRef.current?.isMuted() === true);
              setVolume(playerRef.current?.getVolume() ?? 100);
            } catch {
              // Volume stays at its default when the embed cannot report it.
            }
            // Picture-only clips are silent whatever the video's own volume is.
            if (question.youtubeMode === 'video') {
              callYouTubePlayer(playerRef.current, 'mute');
              setMuted(true);
            }
            setYoutubeReady(true);
            if (warmingRef.current && playsWhenOpenRef.current) {
              let keepMuted = false;
              try { keepMuted = playerRef.current?.isMuted() === true; } catch { /* sound is on */ }
              warmUp = { keepMuted };
              callYouTubePlayer(playerRef.current, 'mute');
              callYouTubePlayer(playerRef.current, 'seekTo', from, true);
              callYouTubePlayer(playerRef.current, 'playVideo');
              return;
            }
            // A real embed starts playing on seekTo unless it is paused, so a clip that has to wait is only cued (and only when
            // `start`, which takes whole seconds, is not exact enough).
            if (autoStartRef.current) {
              // The Host or player just pressed a button to get here, so the browser allows sound; a blocked start leaves the play button.
              callYouTubePlayer(playerRef.current, 'seekTo', from, true);
              callYouTubePlayer(playerRef.current, 'playVideo');
            } else if (!Number.isInteger(from)) {
              callYouTubePlayer(playerRef.current, 'cueVideoById', embedId, from);
            }
          },
          onStateChange: ({ data }) => {
            lastState = data;
            if (!warmUp) {
              onState(data);
              return;
            }
            // A clip that starts after 0:00 and is not there yet has an ad in front: it runs out, unheard, behind the countdown.
            if (data !== api.PlayerState.PLAYING || !clipIsRunning()) return;
            // Played once: from here it waits, paused, at its start.
            lastState = undefined;
            callYouTubePlayer(playerRef.current, 'pauseVideo');
            callYouTubePlayer(playerRef.current, 'seekTo', from, true);
          },
          onError: ({ data }) => {
            if (disposed) return;
            if (soundcloud || data !== YOUTUBE_STREAM_ERROR) {
              setMediaError(t(loadError));
              return;
            }
            disposed = true;
            nextSession();
            // A clip cut on its way or while it played goes on in the next embed, also when only the Host's hand had started it.
            if (!clipEndedRef.current && (lastState === api.PlayerState.PLAYING || lastState === api.PlayerState.BUFFERING)) setWanted(true);
            // A clip that is over keeps its finished state: the new embed only waits for a replay.
            if (clipEndedRef.current) reachedRef.current = undefined;
            if (switchesRef.current + 1 >= sessionCount()) {
              if (clipEndedRef.current) return;
              setMediaError(t((clipEnd ?? Infinity) > YOUTUBE_SERVED_SEC ? 'youtubeCutError' : 'youtubeVideoLoadError'));
              return;
            }
            switchesRef.current += 1;
            setSwitches(switchesRef.current);
            restartPlayer();
          },
          onAutoplayBlocked: () => setAutoplayBlocked(true),
        },
      };
      // YouTube's sessions are about its own cut clips.
      playerRef.current = soundcloud ? new api.Player(containerRef.current, options) : createSessionPlayer(api, containerRef.current, options);
    }).catch(() => {
      if (!disposed) setMediaError(t(loadError));
    });
    return () => {
      disposed = true;
      window.clearInterval(interval);
      // YouTube remembers a mute for the next embed: a warm-up cut short must not leave it silent.
      if (warmUp) unmuteAfterWarmUp();
      endWarmUpRef.current = () => undefined;
      callYouTubePlayer(playerRef.current, 'destroy');
      playerRef.current = null;
    };
  }, [question.audioSourceType, question.audioStartSec, question.audioEndSec, question.audioDurationSec, embedId, soundcloud, question.youtubeMode, finishClip, stirChrome, restartPlayer, locale, attempt]);

  const clipEnd = clipEndOf(question);
  const isEmbed = soundcloud || question.audioSourceType === 'youtube';
  const video = mediaIsVideo(question, mimeType);
  const requestPlayback = () => {
    const element = audioRef.current ?? videoRef.current;
    // A clip that already reached its end restarts from the start instead of stopping again at once.
    if (element && (element.ended || (clipEnd !== undefined && element.currentTime >= clipEnd))) element.currentTime = question.audioStartSec;
    const playback = element?.play();
    if (playback) {
      void playback.then(() => setNeedsUserGesture(false)).catch(() => setNeedsUserGesture(true));
    }
  };
  const mediaElement = () => audioRef.current ?? videoRef.current;
  // `canplay` comes back after every seek: acting on it again would resume a paused clip and restart one sought to its end.
  const autoPlayedRef = useRef('');
  const startOnce = () => {
    if (autoPlayedRef.current === mediaUrl) return;
    autoPlayedRef.current = mediaUrl;
    requestPlayback();
  };
  /**
   * The Host's own press for a clip that has not begun (autoplay is off after a reload): if this embed is cut before the clip
   * runs, the next one starts it without another press. YouTube need not have reported any state by then.
   */
  const askForClip = () => { if (!youtubeStarted) setWanted(true); };
  const replayClip = () => {
    if (held) return;
    if (Date.now() - clipEndedAtRef.current < REPLAY_GUARD_MS) return;
    onReplay?.();
    setClipEnded(false);
    reachedRef.current = undefined;
    if (isEmbed) {
      const player = playerRef.current;
      if (!youtubeReady || !player) return;
      askForClip();
      stirChrome();
      try {
        player.seekTo(question.audioStartSec, true);
        player.playVideo();
      } catch {
        // The embed is not ready or already torn down.
      }
      return;
    }
    const element = mediaElement();
    if (!element) return;
    element.currentTime = question.audioStartSec;
    requestPlayback();
  };
  const retryClip = () => {
    setMediaError('');
    setSwitches(0);
    setWanted(true);
    autoPlayedRef.current = '';
    restartPlayer();
  };
  const retry = { label: t('imageLoadRetry'), run: retryClip };
  const takeEarlier = () => { reachedRef.current = undefined; setEarly(true); setClipEnded(false); retryClip(); };
  // Only a clip that reaches past the served minute has an earlier fragment to offer.
  const playEarlier = !early && mediaError === t('youtubeCutError') ? { label: t('youtubePlayFirstMinute'), run: takeEarlier } : undefined;
  // Trying every session takes close to a minute: after the first cut the Host is told, and need not wait it out.
  const cutRetrying = !early && switches > 0 && (clipEndOf(question) ?? Infinity) > YOUTUBE_SERVED_SEC
    && !youtubeStarted && !clipEnded && !mediaError && !warming && (!stopPlayback || wanted);
  // The clip is due and has not begun: the embed loads, or an ad or a blocked autoplay stands in front of it.
  const youtubeWaiting = isEmbed && !youtubeStarted && autoStart && !held && !mediaError;
  const waitingReady = youtubeWaiting && youtubeReady;
  useEffect(() => {
    setSlowStart(false);
    if (!waitingReady) return undefined;
    const id = window.setTimeout(() => setSlowStart(true), SLOW_START_MS);
    return () => window.clearTimeout(id);
  }, [waitingReady, embedId]);
  useEffect(() => {
    if (!youtubePlaying) return undefined;
    const id = window.setTimeout(() => setClearRound(chromeRound), CHROME_MS);
    return () => window.clearTimeout(id);
  }, [youtubePlaying, chromeRound]);
  // After a cut, only an embed that plays something (an ad) opens by itself: a stalled one would show its thumbnail and title.
  // SoundCloud has no ads and its widget names the track, so it opens only by the Host's hand.
  const playerOpen = youtubeReady && !held && !stopPlayback && !warming && (reveal ?? (!soundcloud && youtubeWaiting && slowStart && (switches === 0 || youtubePlaying)));
  const adActive = youtubeWaiting || playerOpen;
  const soundOnly = youtubeMode === 'audio' || held;
  const onAdChangeRef = useRef(onAdChange);
  onAdChangeRef.current = onAdChange;
  useEffect(() => {
    onAdChangeRef.current?.(adActive);
    return () => onAdChangeRef.current?.(false);
  }, [adActive]);
  const toggleClip = () => {
    if (held) return;
    if (isEmbed) {
      if (!youtubeReady) return;
      if (clipEnded) replayClip();
      else if (youtubePlaying) callYouTubePlayer(playerRef.current, 'pauseVideo');
      else { askForClip(); callYouTubePlayer(playerRef.current, 'playVideo'); }
      return;
    }
    const element = mediaElement();
    if (!element) return;
    if (element.paused) requestPlayback();
    else element.pause();
  };
  const seekToClipSecond = (secondsIntoClip: number) => {
    // Seeking a clip that never started would start it.
    if (held || (isEmbed && stopPlayback && !youtubeStarted)) return;
    const target = question.audioStartSec + Math.max(0, secondsIntoClip);
    const limit = clipEnd !== undefined ? clipEnd - 0.1 : undefined;
    const position = limit !== undefined ? Math.min(target, limit) : target;
    if (limit !== undefined && target >= limit) {
      // Seeking to the very end finishes the clip, exactly like playing it out.
      if (isEmbed) callYouTubePlayer(playerRef.current, 'pauseVideo');
      else mediaElement()?.pause();
      finishClip();
      return;
    }
    setClipEnded(false);
    if (isEmbed) {
      stirChrome();
      callYouTubePlayer(playerRef.current, 'seekTo', position, true);
    }
    else if (mediaElement()) mediaElement()!.currentTime = position;
  };
  const seekByClip = (delta: number) => {
    if (isEmbed) {
      try {
        seekToClipSecond((playerRef.current?.getCurrentTime() ?? question.audioStartSec) + delta - question.audioStartSec);
      } catch {
        // The embed is not ready.
      }
      return;
    }
    const element = mediaElement();
    if (element) seekToClipSecond(element.currentTime + delta - question.audioStartSec);
  };
  const toggleMute = () => {
    if (isEmbed) {
      if (youtubeMode === 'video') return;
      callYouTubePlayer(playerRef.current, muted ? 'unMute' : 'mute');
      setMuted(!muted);
      return;
    }
    const element = mediaElement();
    if (element) element.muted = !element.muted;
  };
  const changeVolume = (next: number) => {
    callYouTubePlayer(playerRef.current, 'setVolume', next);
    if (next > 0 && muted) callYouTubePlayer(playerRef.current, 'unMute');
    setVolume(next);
    setMuted(next === 0);
  };
  const cycleRate = () => {
    let rates = PLAYBACK_RATES;
    try {
      const offered = playerRef.current?.getAvailablePlaybackRates?.();
      if (offered?.length) rates = PLAYBACK_RATES.filter((candidate) => offered.includes(candidate));
    } catch {
      // Keep the default list.
    }
    const next = rates[(rates.indexOf(rate) + 1) % rates.length] ?? 1;
    callYouTubePlayer(playerRef.current, 'setPlaybackRate', next);
    setRate(next);
  };
  const toggleCaptions = () => {
    callYouTubePlayer(playerRef.current, captions ? 'unloadModule' : 'loadModule', 'captions');
    setCaptions(!captions);
  };
  // Keys and commands reach a clip only once its question is open.
  const hasClip = !warming && (isEmbed ? youtubeReady : !!mediaUrl && !mediaError);
  useEffect(() => {
    if (warming) return;
    endWarmUpRef.current();
    // A file that buffered behind the countdown has had its `canplay` already.
    const element = mediaElement();
    if (playsWhenOpen && element && element.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) startOnce();
    // Only the end of the warm-up matters here; a clip that loads later starts from its own `canplay`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warming]);
  useClipShortcuts({
    toggle: () => { if (hasClip) toggleClip(); },
    replay: () => { if (hasClip) replayClip(); },
    mute: () => { if (hasClip) toggleMute(); },
    seekBy: (delta) => { if (hasClip) seekByClip(delta); },
  });
  const lastCommandRef = useRef(clipCommand?.id);
  useEffect(() => {
    if (!clipCommand || clipCommand.id === lastCommandRef.current) return;
    lastCommandRef.current = clipCommand.id;
    // A clip that is over (played out or skipped) has nothing to go on with: only the question's clock runs on.
    if (!hasClip || (clipCommand.mode === 'resume' && stopPlayback)) return;
    setClipEnded(false);
    if (clipCommand.mode === 'restart') {
      // The Host hears the end of the restarted clip again.
      clipEndedRef.current = false;
      reachedRef.current = undefined;
      if (isEmbed) {
        stirChrome();
        callYouTubePlayer(playerRef.current, 'seekTo', question.audioStartSec, true);
        callYouTubePlayer(playerRef.current, 'playVideo');
        return;
      }
      const element = mediaElement();
      if (element) element.currentTime = question.audioStartSec;
    }
    if (isEmbed) callYouTubePlayer(playerRef.current, 'playVideo');
    else requestPlayback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipCommand?.id]);
  useEffect(() => {
    if (!stopPlayback) return;
    videoRef.current?.pause();
    audioRef.current?.pause();
    callYouTubePlayer(playerRef.current, 'pauseVideo');
  }, [stopPlayback]);

  /** What the <video> and <audio> clip players share. */
  const clipProps = {
    src: mediaUrl,
    controls: !held,
    preload: 'auto',
    onLoadedMetadata: (event: SyntheticEvent<HTMLMediaElement>) => { event.currentTarget.currentTime = question.audioStartSec; },
    onCanPlay: autoStart ? startOnce : undefined,
    onPlay: (event: SyntheticEvent<HTMLMediaElement>) => { if (held) { event.currentTarget.pause(); return; } setNeedsUserGesture(false); setClipEnded(false); onClipStarted(clipSecondsOf(question, event.currentTarget.duration)); },
    onTimeUpdate: (event: SyntheticEvent<HTMLMediaElement>) => {
      if (clipEnd !== undefined && event.currentTarget.currentTime >= clipEnd) {
        event.currentTarget.pause();
        finishClip();
      }
    },
    onEnded: finishClip,
  };

  return (
    <div className="host-media-player" onMouseDown={pressWithoutFocus}>
      {question.imageUrl && <ImageStage
        src={question.imageUrl}
        alt={question.imageAlt ?? ''}
        focus={question.imageFocus}
        startZoom={question.imageZoom}
        onActivate={onImageActivate}
        wheelZoom={imageWheelZoom}
        labels={{ error: t('questionImageLoadError'), retry: t('imageLoadRetry'), reset: t('imageZoomReset') }}
      />}
      {isEmbed && mediaError ? <MediaFrame video failed text={mediaError} retry={retry} other={playEarlier} /> : isEmbed ? (
        <>
          <div key={attempt} className={`youtube-player is-mode-${youtubeMode}${youtubePlaying ? ' is-playing' : ''}${playerOpen ? ' is-open' : ''}`} data-clip-mode={youtubeMode}>
            <div ref={containerRef} />
            {!playerOpen && (
              // Neither a thumbnail nor a title may give the answer away: the cover stays until the clip runs, and for good on
              // sound-only clips and on a clip that waits for the auction.
              <YouTubeStage
                covered={soundOnly || !youtubeStarted}
                soundOnly={soundOnly}
                masked={!youtubePlaying || clearRound !== chromeRound}
                loadingLabel={youtubeWaiting && !cutRetrying ? t('youtubeCoverLoading') : undefined}
                // Once the clip is over or paused, the replay or play button takes this place.
                art={!cutRetrying && !clipEnded && (youtubePlaying || !youtubeReady || held)}
              />
            )}
            {youtubeReady && !held && !warming && (
              <YouTubeIdleControls
                playerRef={playerRef}
                playing={youtubePlaying}
                waiting={youtubeWaiting}
                ended={clipEnded}
                clipStart={question.audioStartSec}
                clipEnd={clipEnd}
                onToggle={toggleClip}
                onReplay={replayClip}
                onSeek={seekToClipSecond}
                extras={{
                  muted, volume, rate, captions, silent: youtubeMode === 'video', soundOnlySource: soundcloud,
                  onToggleMute: toggleMute, onVolume: changeVolume, onCycleRate: cycleRate, onToggleCaptions: toggleCaptions,
                  labels: { mute: t('mediaMute'), unmute: t('mediaUnmute'), volume: t('mediaVolume'), speed: t('mediaSpeed'), captions: t('mediaCaptions') },
                }}
                labels={{ play: t('mediaPlayClip'), pause: t('mediaPauseClip'), replay: t('mediaReplayClip'), finished: t('mediaClipFinished'), progress: t('mediaClipProgress') }}
              />
            )}
            {cutRetrying && (
              <div className="youtube-cut-notice">
                <span className="youtube-spinner" aria-hidden="true" />
                <p role="status">{t('youtubeCutRetrying')}</p>
                <button type="button" className="button button-quiet" onClick={takeEarlier}>{t('youtubePlayFirstMinute')}</button>
              </div>
            )}
          </div>
        </>
      ) : mediaUrl && !mediaError ? (
        video
          ? <video {...clipProps} ref={videoRef} className={held ? 'is-held' : undefined} onError={() => setMediaError(t('mediaLoadError'))} />
          : <audio {...clipProps} ref={audioRef} onError={() => setMediaError(t('audioLoadError'))} />
      ) : question.audioSourceType === 'upload' ? (
        // The file is read from the browser's storage; until it arrives this is loading, not an error.
        mediaError || !question.uploadedMediaId
          ? <MediaFrame video={video} failed text={mediaError || t('noMediaForQuestion')} />
          : <MediaFrame video={video} text={t('mediaLoading')} />
      ) : mediaError ? <MediaFrame video={video} failed text={mediaError} retry={retry} /> : null}
      {question.audioSourceType && <MediaClipBar
        ended={clipEnded}
        finishedLabel={t('mediaClipFinished')}
        loadingLabel={youtubeWaiting && playerOpen ? t(soundcloud ? 'youtubeCoverLoading' : 'youtubeLoadingHint') : undefined}
        replayLabel={t('mediaReplayClip')}
        // YouTube has its own replay button inside the player.
        onReplay={!isEmbed && hasClip && !held ? replayClip : undefined}
        hint={hasClip && !held && !mediaError ? t(cinemaKey ? 'mediaShortcutsHintCinema' : 'mediaShortcutsHint') : ''}
      >
        {isEmbed && youtubeReady && !held && !clipEnded && !stopPlayback && !mediaError && (
          <button type="button" className="button button-quiet youtube-reveal-toggle" aria-pressed={playerOpen} onClick={() => setReveal(!playerOpen)}>
            {t(playerOpen ? 'youtubeHidePlayer' : soundcloud ? 'soundcloudRevealPlayer' : 'youtubeRevealPlayer')}
          </button>
        )}
        {isEmbed && youtubeReady && !stopPlayback && !youtubeStarted && (slowStart || autoplayBlocked || !autoPlay) && youtubeMode !== 'video' && !mediaError && <button type="button" className="button button-quiet" onClick={() => { askForClip(); callYouTubePlayer(playerRef.current, 'playVideo'); }}>{t('enableSound')}</button>}
        {(needsUserGesture || (!autoPlay && !isEmbed)) && !stopPlayback && <button type="button" className="button button-quiet" onClick={requestPlayback}>{t('enableSound')}</button>}
        {actions}
      </MediaClipBar>}
    </div>
  );
}
