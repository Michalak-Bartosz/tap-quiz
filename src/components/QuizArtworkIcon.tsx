import { type QuizIconId } from '../domain';


export function QuizSpeciesIcon({ species }: { species: 'koala' | 'beaver' }) {
  if (species === 'koala') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-species="koala">
        <g stroke="#34443f" strokeWidth="2.5" strokeLinejoin="round">
          <ellipse cx="15.5" cy="24" rx="11" ry="13" fill="#dce4e1" />
          <ellipse cx="48.5" cy="24" rx="11" ry="13" fill="#dce4e1" />
          <ellipse cx="15.5" cy="24" rx="5.5" ry="7" fill="#e99f9a" stroke="none" />
          <ellipse cx="48.5" cy="24" rx="5.5" ry="7" fill="#e99f9a" stroke="none" />
          <path d="M16 28c0-12 7-19 16-19s16 7 16 19v12c0 11-7 17-16 17s-16-6-16-17z" fill="#c8d2ce" />
          <ellipse cx="25" cy="31" rx="2.3" ry="3" fill="#263832" stroke="none" />
          <ellipse cx="39" cy="31" rx="2.3" ry="3" fill="#263832" stroke="none" />
          <circle cx="23.8" cy="29.8" r=".7" fill="#fff" stroke="none" />
          <circle cx="37.8" cy="29.8" r=".7" fill="#fff" stroke="none" />
          <ellipse cx="25" cy="39" rx="7.5" ry="6" fill="#edf0eb" stroke="none" />
          <ellipse cx="39" cy="39" rx="7.5" ry="6" fill="#edf0eb" stroke="none" />
          <path d="M27 34c0-4 2-6 5-6s5 2 5 6-2 7-5 7-5-3-5-7z" fill="#34413c" />
          <path d="M32 41v3m0 0c-1.6 2-3.4 2-5 0m5 0c1.6 2 3.4 2 5 0" fill="none" stroke="#34413c" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="20" cy="39" r="2" fill="#e99f9a" stroke="none" opacity=".8" />
          <circle cx="44" cy="39" r="2" fill="#e99f9a" stroke="none" opacity=".8" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-species="beaver">
      <g stroke="#47352d" strokeWidth="2.5" strokeLinejoin="round">
        <ellipse cx="20" cy="20" rx="7" ry="7.5" fill="#9b5736" />
        <ellipse cx="44" cy="20" rx="7" ry="7.5" fill="#9b5736" />
        <ellipse cx="20" cy="20" rx="3.5" ry="4" fill="#e7a36f" stroke="none" />
        <ellipse cx="44" cy="20" rx="3.5" ry="4" fill="#e7a36f" stroke="none" />
        <path d="M13 30c0-12 8-20 19-20s19 8 19 20v10c0 11-8 17-19 17s-19-6-19-17z" fill="#bd713f" />
        <path d="M17 38c1-5 5-8 10-8 3 0 5 1 5 3 0 5-5 10-11 10-3 0-5-2-4-5zm30 0c-1-5-5-8-10-8-3 0-5 1-5 3 0 5 5 10 11 10 3 0 5-2 4-5z" fill="#e2a36f" stroke="none" />
        <ellipse cx="25" cy="27" rx="2.2" ry="2.8" fill="#302b28" stroke="none" />
        <ellipse cx="39" cy="27" rx="2.2" ry="2.8" fill="#302b28" stroke="none" />
        <circle cx="24.3" cy="26.2" r=".65" fill="#fff" stroke="none" />
        <circle cx="38.3" cy="26.2" r=".65" fill="#fff" stroke="none" />
        <path d="M26 35c0-3 2-5 6-5s6 2 6 5c0 3-3 5-6 5s-6-2-6-5z" fill="#382b27" />
        <path d="M32 40v3m0 0c-2 0-4 1-5 3v6c0 2 2 3 5 3s5-1 5-3v-6c-1-2-3-3-5-3z" fill="#fff8e9" />
        <path d="M32 43v11" fill="none" stroke="#c9b9a2" strokeWidth="1.2" />
      </g>
    </svg>
  );
}

export function QuizArtworkIcon({ icon }: { icon: QuizIconId }) {
  if (icon === 'koala' || icon === 'beaver') return <QuizSpeciesIcon species={icon} />;
  if (icon === 'sparkle') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-icon="sparkle">
        <path d="m32 5 7.5 19.5L59 32l-19.5 7.5L32 59l-7.5-19.5L5 32l19.5-7.5z" fill="#ffe08a" stroke="#fff4cd" strokeWidth="2" strokeLinejoin="round" />
        <path d="m50 7 2.5 6.5L59 16l-6.5 2.5L50 25l-2.5-6.5L41 16l6.5-2.5z" fill="#fff4cd" />
      </svg>
    );
  }
  if (icon === 'book') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-icon="book">
        <path d="M8 13c9-3 17-1 24 5v36c-7-6-15-8-24-5z" fill="#fff4d8" stroke="#314640" strokeWidth="3" strokeLinejoin="round" />
        <path d="M56 13c-9-3-17-1-24 5v36c7-6 15-8 24-5z" fill="#e1efff" stroke="#314640" strokeWidth="3" strokeLinejoin="round" />
        <path d="M14 22c5-1 10 0 14 3m-14 5c5-1 10 0 14 3m22-11c-5-1-10 0-14 3m14 5c-5-1-10 0-14 3" fill="none" stroke="#7193a8" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M32 18v36" fill="none" stroke="#314640" strokeWidth="2" />
      </svg>
    );
  }
  if (icon === 'music') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-icon="music">
        <path d="M38 12v32.5a8.5 8.5 0 1 1-4-7.2V20l22-5v23.5a8.5 8.5 0 1 1-4-7.2V10z" fill="#f3c7f5" stroke="#553b67" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M38 23 56 19" fill="none" stroke="#fff1ff" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (icon === 'leaf') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-icon="leaf">
        <path d="M54 10C29 10 12 18 10 37c-1 10 6 17 16 16 19-2 27-19 28-43z" fill="#a9e3aa" stroke="#315b45" strokeWidth="3" strokeLinejoin="round" />
        <path d="M12 53c8-12 18-21 34-32M25 40l-1-12m10 3 12 1" fill="none" stroke="#477f57" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  if (icon === 'globe') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-icon="globe">
        <circle cx="32" cy="32" r="25" fill="#b9e3f2" stroke="#31506a" strokeWidth="3" />
        <path d="M8 32h48M32 7c8 7 12 15 12 25S40 50 32 57M32 7c-8 7-12 15-12 25s4 18 12 25M13 19h38M13 45h38" fill="none" stroke="#4b8aa3" strokeWidth="2.5" />
        <path d="M20 17c4-3 8-4 12-4m-20 23c5 2 10 3 15 3" fill="none" stroke="#e9f8fb" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-icon="trophy">
      <path d="M18 10h28v13c0 12-5 19-14 19s-14-7-14-19z" fill="#ffd46a" stroke="#684e27" strokeWidth="3" strokeLinejoin="round" />
      <path d="M18 16H9v7c0 8 5 12 13 12m24-19h9v7c0 8-5 12-13 12M32 42v9m-9 4h18m-15-4h12" fill="none" stroke="#684e27" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m32 16 2.4 5 5.6.8-4 3.9.9 5.6-4.9-2.6-4.9 2.6.9-5.6-4-3.9 5.6-.8z" fill="#fff4c9" />
    </svg>
  );
}
