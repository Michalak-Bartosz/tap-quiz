import { Icon } from './Icon';
import './back-link.css';

/** "← Back to library": the same link, size and spacing on every screen that has one. */
export function BackLink({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return <button type="button" className="back-link" disabled={disabled} onClick={onClick}><Icon name="arrowBack" /> {label}</button>;
}
