import { useEffect, useRef, useState } from 'react';
import { decodeQR } from 'qr/decode.js';
import { parseRoomAccessCode } from '../app/roomUrl';
import type { AppModel } from '../app/useAppModel';
import { Modal } from '../ui/notify/Modal';

const SCAN_EVERY_MS = 150;
/** The longest side of the square that is searched: enough for the Host's code across a room, cheap enough for an old phone. */
const MAX_SIDE = 720;

/** The text of the QR code in the middle square of the frame (the part the preview shows), or null. */
function readFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): string | null {
  const side = Math.min(video.videoWidth, video.videoHeight);
  if (!side) return null;
  const size = Math.min(side, MAX_SIDE);
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size);
  try {
    return decodeQR(context.getImageData(0, 0, size, size));
  } catch {
    return null;
  }
}

/** A page in the background gives the camera back. */
function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

type ScannerProps = { t: AppModel['t']; onFound: (invitation: string) => void; onClose: () => void };

/** Reads the Room's QR code with the camera. The picture stays on this device. */
export function QrScannerDialog({ t, onFound, onClose }: ScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // The parent renders often; a new callback must not restart the camera.
  const foundRef = useRef(onFound);
  foundRef.current = onFound;
  const [problem, setProblem] = useState<'scanDenied' | 'scanFailed' | null>(null);
  const [foreign, setForeign] = useState(false);
  const visible = usePageVisible();

  useEffect(() => {
    const video = videoRef.current;
    if (!visible || !video) return;
    let stopped = false;
    let timer = 0;
    let stream: MediaStream | null = null;
    const canvas = document.createElement('canvas');
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    const scan = () => {
      const text = readFrame(video, canvas);
      if (text !== null) {
        if (parseRoomAccessCode(text)) return foundRef.current(text);
        setForeign(true);
      }
      timer = window.setTimeout(scan, SCAN_EVERY_MS);
    };
    const start = async () => {
      setProblem(null);
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      // Closed while the browser was asking for permission.
      if (stopped) return stop();
      // Unplugged, or taken away by the system.
      stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (!stopped) setProblem('scanFailed'); });
      video.srcObject = stream;
      await video.play();
      if (!stopped) scan();
    };
    start().catch((error: unknown) => {
      if (stopped) return;
      stop();
      setProblem(error instanceof DOMException && error.name === 'NotAllowedError' ? 'scanDenied' : 'scanFailed');
    });
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stop();
      video.srcObject = null;
    };
  }, [visible]);

  return (
    <Modal labelledBy="qr-scan-title" className="qr-scan" initialFocus={cancelRef} onDismiss={onClose}>
      <h2 id="qr-scan-title">{t('scanTitle')}</h2>
      <div className="qr-scan-view" hidden={problem !== null}>
        <video ref={videoRef} muted playsInline aria-hidden="true" />
      </div>
      {problem ? <p role="alert">{t(problem)}</p> : <p role="status">{t(foreign ? 'scanNotInvite' : 'scanHint')}</p>}
      <div className="dialog-actions">
        <button ref={cancelRef} type="button" className="button button-quiet" onClick={onClose}>{t('cancel')}</button>
      </div>
    </Modal>
  );
}
