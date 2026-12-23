import { useEffect } from 'react';
import { translate } from '../i18n/index';
import { HOST_SESSION_KEY, PRESENCE_POLL_MS, PRESENCE_TIMEOUT_MS } from '../app/constants';
import { disposeHostSync, flushHostSync } from './hostSync';
import { readSavedHostSession } from '../app/storage';
import type { AppState } from '../app/useAppState';

/**
 * The Host's presence across browser tabs: a second tab can take the Room over, a tab without a Room learns that another
 * one hosts it, and the saved session follows the storage. Also flushes coalesced state when the tab goes away.
 */
export type HostPresenceState = Pick<AppState, 'locale' | 'setNotice' | 'hostRuntime' | 'hostRef' | 'hostChannelRef' | 'lastPresenceRef' | 'playerRef' | 'setSnapshot' | 'setRoomKeyText' | 'setRoomId' | 'setScreen' | 'setHostRuntime' | 'savedHostSession' | 'setSavedHostSession' | 'setOtherTabActive'>;

export function useHostPresence(state: HostPresenceState) {
  const { locale, setNotice, hostRuntime, hostRef, hostChannelRef, lastPresenceRef, playerRef, setSnapshot, setRoomKeyText, setRoomId, setScreen, setHostRuntime, savedHostSession, setSavedHostSession, setOtherTabActive } = state;

  useEffect(() => () => {
    hostRef.current?.peer.destroy();
    playerRef.current?.peer.destroy();
  }, []);

  useEffect(() => {
    if (!('BroadcastChannel' in window)) return;
    const channel = new BroadcastChannel('tapquiz_host_control_v1');
    hostChannelRef.current = channel;
    channel.onmessage = (event: MessageEvent<{ type?: string; roomId?: string }>) => {
      const activeHost = hostRef.current;
      if (event.data?.type === 'PRESENCE_ACTIVE') {
        lastPresenceRef.current = Date.now();
        setOtherTabActive(true);
        return;
      }
      if (activeHost && event.data?.type === 'PRESENCE_QUERY') {
        channel.postMessage({ type: 'PRESENCE_ACTIVE', roomId: activeHost.roomId });
        return;
      }
      if (!activeHost || event.data?.type !== 'TAKEOVER' || activeHost.roomId !== event.data.roomId) return;
      // The other tab reads the saved session next: nothing may still be waiting to be written.
      flushHostSync(activeHost);
      activeHost.peer.destroy();
      disposeHostSync(activeHost);
      hostRef.current = null;
      setHostRuntime(null);
      setSnapshot(null);
      setRoomId('');
      setRoomKeyText('');
      setScreen('library');
      setNotice(translate(locale, 'hostMovedTabs'), 'warning');
    };
    return () => {
      channel.close();
      hostChannelRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!savedHostSession || hostRuntime) {
      setOtherTabActive(false);
      return;
    }
    const poll = () => {
      if (Date.now() - lastPresenceRef.current > PRESENCE_TIMEOUT_MS) setOtherTabActive(false);
      hostChannelRef.current?.postMessage({ type: 'PRESENCE_QUERY' });
    };
    poll();
    const interval = window.setInterval(poll, PRESENCE_POLL_MS);
    return () => window.clearInterval(interval);
  }, [savedHostSession, hostRuntime]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === HOST_SESSION_KEY || event.key === null) {
        setSavedHostSession(readSavedHostSession());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    // Do not lose the coalesced state when the tab goes away.
    const flush = () => flushHostSync(hostRef.current);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, []);
}
