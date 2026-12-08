import { type ReactNode } from 'react';
import { type QuizIconId } from '../domain';

/** 24x24 line glyphs with a soft tinted fill; they inherit `currentColor` from the tile. */
const GLYPHS: Partial<Record<QuizIconId, ReactNode>> = {
  koala: <><circle cx="5" cy="8.5" r="3.4" fill="currentColor" fillOpacity=".3" /><circle cx="19" cy="8.5" r="3.4" fill="currentColor" fillOpacity=".3" /><circle cx="12" cy="12.8" r="7.2" fill="currentColor" fillOpacity=".3" /><path d="M9.3 11.6h.01M14.7 11.6h.01" strokeWidth="2.4" /><path d="M10.4 13.8c0-1.3.7-2.1 1.6-2.1s1.6.8 1.6 2.1-.7 2.4-1.6 2.4-1.6-1.1-1.6-2.4z" fill="currentColor" /></>,
  beaver: <><circle cx="7.2" cy="5.8" r="2.2" fill="currentColor" fillOpacity=".3" /><circle cx="16.8" cy="5.8" r="2.2" fill="currentColor" fillOpacity=".3" /><path fill="currentColor" fillOpacity=".3" d="M5.2 12.2a6.8 6.8 0 0 1 13.6 0v1.3c0 3.6-3 6.2-6.800 6.200s-6.800-2.600-6.800-6.200z" /><path d="M9.3 10.4h.01M14.7 10.4h.01" strokeWidth="2.4" /><path d="M10.3 12.6h3.4l-.6 1.500h-2.200z" fill="currentColor" /><rect x="10.4" y="15" width="3.2" height="4.200" rx=".9" fill="#fff" fillOpacity=".85" /><path d="M12 15v4.200" /></>,
  sparkle: <><path fill="currentColor" fillOpacity=".3" d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path fill="currentColor" d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" stroke="none" /></>,
  trophy: <><path fill="currentColor" fillOpacity=".3" d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8M9.5 18h5" /></>,
  star: <><path fill="currentColor" fillOpacity=".3" d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></>,
  bolt: <><path fill="currentColor" fillOpacity=".3" d="M13 2L4 14h7l-1 8 9-12h-7z" /></>,
  heart: <><path fill="currentColor" fillOpacity=".3" d="M12 20.5S4.5 16 4.5 10A4.2 4.2 0 0 1 12 7.8 4.2 4.2 0 0 1 19.5 10c0 6-7.5 10.5-7.5 10.5z" /></>,
  flag: <><path fill="currentColor" fillOpacity=".3" d="M5 4h11l-2 4 2 4H5z" /><path d="M5 21V4" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /></>,
  bulb: <><path fill="currentColor" fillOpacity=".3" d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /><path d="M9.5 18.5h5M10.5 21h3" /></>,
  crown: <><path fill="currentColor" fillOpacity=".3" d="M4 7l4.5 5L12 5l3.5 7L20 7l-1.5 11h-13z" /><path d="M5.5 21h13" /></>,
  rocket: <><path fill="currentColor" fillOpacity=".3" d="M12 2c3.5 2.5 5 6.5 4 11l-4 3-4-3c-1-4.5.5-8.5 4-11z" /><circle cx="12" cy="9" r="1.6" /><path d="M8 13l-3 3 1 3 3-1M16 13l3 3-1 3-3-1M12 17v4" /></>,
  gift: <><path fill="currentColor" fillOpacity=".3" d="M4 11h16v9H4z" /><path d="M3 7h18v4H3zM12 7v13M12 7C10 3 6 4 7 7M12 7c2-4 6-3 5 0" /></>,
  question: <><circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".3" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01" strokeWidth="2.2" /></>,
  book: <><path fill="currentColor" fillOpacity=".3" d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13C17 4 14 4.5 12 6z" /><path d="M12 6v13" /></>,
  globe: <><circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".3" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  atom: <><ellipse cx="12" cy="12" rx="10" ry="4" /><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" /><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /></>,
  flask: <><path fill="currentColor" fillOpacity=".3" d="M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3z" /><path d="M9 3h6M7.5 15h9" /></>,
  calculator: <><rect x="5" y="3" width="14" height="18" rx="2.5" fill="currentColor" fillOpacity=".3" /><path d="M8 6.5h8v3H8zM9 13h.01M12 13h.01M15 13h.01M9 17h.01M12 17h.01M15 17h.01" strokeWidth="2.2" /></>,
  pencil: <><path fill="currentColor" fillOpacity=".3" d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" /><path d="M14.5 6.5l3 3" /></>,
  cap: <><path fill="currentColor" fillOpacity=".3" d="M2 9l10-5 10 5-10 5z" /><path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5M22 9v6" /></>,
  chat: <><path fill="currentColor" fillOpacity=".3" d="M4 5h16v11h-9.500l-4 4v-4H4z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  code: <><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14" /></>,
  music: <><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" fill="currentColor" fillOpacity=".3" /><circle cx="17" cy="16" r="3" fill="currentColor" fillOpacity=".3" /></>,
  film: <><rect x="3" y="4" width="18" height="16" rx="2.5" fill="currentColor" fillOpacity=".3" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></>,
  gamepad: <><path fill="currentColor" fillOpacity=".3" d="M6 8h12a4 4 0 0 1 4 4v1.5a3.5 3.5 0 0 1-6 2.5L14.5 15h-5L8 16a3.5 3.5 0 0 1-6-2.5V12a4 4 0 0 1 4-4z" /><path d="M7 11v3M5.5 12.5h3M16 11.5h.01M18 13.5h.01" strokeWidth="2" /></>,
  palette: <><path fill="currentColor" fillOpacity=".3" d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.5-1.2.2-2.3 1.5-2.300H17a4 4 0 0 0 4-4c0-5-4-9.5-9-9.500z" /><path d="M7.5 11h.01M10 7.500h.01M15 7.500h.01" strokeWidth="2.2" /></>,
  camera: <><path fill="currentColor" fillOpacity=".3" d="M4 8h3l2-3h6l2 3h3v12H4z" /><circle cx="12" cy="13.5" r="3.5" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" fillOpacity=".3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" /></>,
  dice: <><rect x="4" y="4" width="16" height="16" rx="3.5" fill="currentColor" fillOpacity=".3" /><path d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01" strokeWidth="2.4" /></>,
  leaf: <><path fill="currentColor" fillOpacity=".3" d="M20 4C10 4 4.5 8 4.5 14c0 3 2.5 5.5 5.5 5.500C16 19.5 20 14 20 4z" /><path d="M4 21c3-5 6-8 11-11" /></>,
  paw: <><circle cx="6.5" cy="10" r="2" /><circle cx="10" cy="6" r="2" /><circle cx="14" cy="6" r="2" /><circle cx="17.5" cy="10" r="2" /><path fill="currentColor" fillOpacity=".3" d="M12 12c-3 0-6 3.5-6 6 0 2 2 2.5 3.5 2s2-.8 2.5-.8 1 .8 2.5.8S18 20 18 18c0-2.5-3-6-6-6z" /></>,
  fish: <><path fill="currentColor" fillOpacity=".3" d="M2 12c3-5.5 9-6.5 13-3l5-3v12l-5-3c-4 3.5-10 2.5-13-3z" /><path d="M7 11.500h.01" strokeWidth="2.2" /></>,
  flower: <><circle cx="12" cy="6.5" r="3" fill="currentColor" fillOpacity=".3" /><circle cx="17.2" cy="10.3" r="3" fill="currentColor" fillOpacity=".3" /><circle cx="15.2" cy="16.4" r="3" fill="currentColor" fillOpacity=".3" /><circle cx="8.8" cy="16.4" r="3" fill="currentColor" fillOpacity=".3" /><circle cx="6.8" cy="10.3" r="3" fill="currentColor" fillOpacity=".3" /><circle cx="12" cy="12" r="2" fill="currentColor" /></>,
  tree: <><path fill="currentColor" fillOpacity=".3" d="M12 3l6 8h-3l4 6H5l4-6H6z" /><path d="M12 17v4" /></>,
  sun: <><circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity=".3" /><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.5 12H22M4.9 4.900l1.8 1.800M17.3 17.300l1.8 1.800M4.9 19.100l1.8-1.800M17.3 6.700l1.8-1.8" /></>,
  moon: <><path fill="currentColor" fillOpacity=".3" d="M20 14.500A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.500z" /></>,
  mountain: <><path fill="currentColor" fillOpacity=".3" d="M2 20l7-12 4 6 3-4 6 10z" /><path d="M9 8l1.8 3" /></>,
  drop: <><path fill="currentColor" fillOpacity=".3" d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" /></>,
  fire: <><path fill="currentColor" fillOpacity=".3" d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.2 1.5 1 2.5 2 2.500C11 8.5 11 5.5 12 3z" /></>,
  ball: <><circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".3" /><path d="M3 12h18M12 3v18M5.6 5.600c3 3 3 9.8 0 12.800M18.4 5.600c-3 3-3 9.8 0 12.8" /></>,
  bike: <><circle cx="6" cy="16" r="4" /><circle cx="18" cy="16" r="4" /><path d="M6 16l4-8h5l3 8M10 8H8M13 16l-3-8" /></>,
  coffee: <><path fill="currentColor" fillOpacity=".3" d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" /><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2M8 3v3M12 3v3" /></>,
  pizza: <><path fill="currentColor" fillOpacity=".3" d="M3 6c6-3 12-3 18 0l-9 15z" /><path d="M9 9.500h.01M14 10h.01M11.5 14h.01" strokeWidth="2.6" /></>,
  pin: <><path fill="currentColor" fillOpacity=".3" d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  compass: <><circle cx="12" cy="12" r="9" /><path fill="currentColor" fillOpacity=".3" d="M15.5 8.500l-2 5-5 2 2-5z" /></>,
  landmark: <><path fill="currentColor" fillOpacity=".3" d="M3 9l9-5 9 5z" /><path d="M5 9v9M9 9v9M15 9v9M19 9v9M3 21h18" /></>,
  clock: <><circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".3" /><path d="M12 7v5l3 2" /></>,
  shield: <><path fill="currentColor" fillOpacity=".3" d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
  key: <><circle cx="8" cy="15" r="4" fill="currentColor" fillOpacity=".3" /><path d="M11 12l9-9M16 7l2 2M14 9l2 2" /></>,
};

export function QuizArtworkIcon({ icon }: { icon: QuizIconId }) {
  const species = icon === 'koala' || icon === 'beaver' ? icon : undefined;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-icon={icon} {...(species ? { 'data-species': species } : {})} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {GLYPHS[icon]}
    </svg>
  );
}
