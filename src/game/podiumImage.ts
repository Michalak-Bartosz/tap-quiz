/**
 * The final podium as a shareable PNG. Entry selection is pure (and tested);
 * drawing needs a canvas, and colours come from the live design tokens so the
 * picture matches the current theme without hard-coded values.
 */
import { playedTeams, rankPlayers, rankTeams, type RoomSnapshot } from '../domain';
import { translate, type Locale } from '../i18n';
import { teamLives } from '../round/lives';
import { earnsPlace } from './standings';
import { teamLabel } from '../i18n/teamNames';

export type PodiumEntry = { rank: number; name: string; score: number; lives?: number; detail?: string };

/** Rows that fit the picture; a longer podium shows the first rows and a "+N more" line. */
const MAX_ROWS = 5;
const SIZE = 1080;

/** Everyone ranked 1-3 who earned it with points or by surviving, ties included. */
export function podiumEntries(snapshot: Pick<RoomSnapshot, 'players' | 'teams' | 'teamMode'>, locale: Locale): PodiumEntry[] {
  const entries: PodiumEntry[] = snapshot.teamMode
    ? rankTeams(playedTeams(snapshot.teams, snapshot.players), snapshot.players)
      .map((standing) => ({ rank: standing.rank, name: teamLabel(standing.team, locale) ?? standing.team.name, score: standing.score, lives: teamLives(snapshot.players, standing.team.id),
        detail: snapshot.players.filter((person) => person.teamId === standing.team.id).map((person) => person.nickname).join(' · ') }))
    : rankPlayers(snapshot.players).map((person) => ({ rank: person.rank, name: person.nickname, score: person.score, lives: person.lives }));
  return entries.filter((entry) => entry.rank <= 3 && earnsPlace(entry));
}

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

export function renderPodiumImage(snapshot: RoomSnapshot, locale: Locale): Promise<Blob> {
  const entries = podiumEntries(snapshot, locale);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('canvas unavailable'));
  const display = token('--font-display') || 'sans-serif';
  const body = token('--font-body') || 'sans-serif';
  const medals = ['--medal-gold', '--medal-silver', '--medal-bronze'].map(token);
  ctx.fillStyle = token('--surface') || 'white';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = token('--primary');
  ctx.fillRect(0, 0, SIZE, 24);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';

  ctx.fillStyle = token('--muted');
  ctx.font = `600 36px ${body}`;
  ctx.fillText(translate(locale, 'thatIsAWrap').toUpperCase(), SIZE / 2, 130);
  ctx.fillStyle = token('--ink');
  ctx.font = `800 72px ${display}`;
  ctx.fillText(fit(ctx, snapshot.quiz.title, SIZE - 160), SIZE / 2, 225);

  if (!entries.length) {
    ctx.fillStyle = token('--ink');
    ctx.font = `800 64px ${display}`;
    ctx.fillText(fit(ctx, translate(locale, 'nobodyScored'), SIZE - 160), SIZE / 2, SIZE / 2 + 20);
  }
  const overflow = entries.length > MAX_ROWS ? entries.length - (MAX_ROWS - 1) : 0;
  const shown = overflow ? entries.slice(0, MAX_ROWS - 1) : entries;
  const rows = shown.length + (overflow ? 1 : 0);
  const top = 300;
  const gap = rows > 4 ? 14 : 20;
  const rowHeight = Math.min(150, Math.floor((SIZE - 110 - top - (rows - 1) * gap) / rows));
  const scale = rowHeight / 150;
  shown.forEach((entry, index) => {
    const y = top + index * (rowHeight + gap);
    ctx.fillStyle = token('--card') || 'white';
    ctx.strokeStyle = token('--line');
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(80, y, SIZE - 160, rowHeight, 28);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = medals[Math.min(entry.rank, 3) - 1] || token('--primary');
    ctx.beginPath();
    ctx.arc(170, y + rowHeight / 2, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = token('--ink');
    ctx.textAlign = 'center';
    ctx.font = `800 48px ${display}`;
    ctx.fillText(String(entry.rank), 170, y + rowHeight / 2 + 17);
    // Written like on the screens, and measured first: a long name stops short of a long score.
    const score = new Intl.NumberFormat(locale).format(entry.score);
    ctx.font = `800 54px ${display}`;
    const nameWidth = Math.min(560, SIZE - 120 - ctx.measureText(score).width - 24 - 250);
    ctx.textAlign = 'left';
    ctx.font = `700 46px ${display}`;
    ctx.fillText(fit(ctx, entry.name, nameWidth), 250, y + (entry.detail ? 70 : 90) * scale);
    if (entry.detail) {
      ctx.fillStyle = token('--muted');
      ctx.font = `500 28px ${body}`;
      ctx.fillText(fit(ctx, entry.detail, nameWidth), 250, y + 112 * scale);
    }
    ctx.fillStyle = token('--primary');
    ctx.textAlign = 'right';
    ctx.font = `800 54px ${display}`;
    const hasLives = entry.lives !== undefined;
    ctx.fillText(score, SIZE - 120, y + (hasLives ? 70 * scale : rowHeight / 2 + 19));
    // With lives the places go by them first, so points alone would not explain the order.
    if (hasLives) {
      ctx.fillStyle = token('--muted');
      ctx.font = `600 30px ${body}`;
      ctx.fillText(`♥ ${entry.lives}`, SIZE - 120, y + 114 * scale);
    }
  });
  if (overflow) {
    ctx.fillStyle = token('--muted');
    ctx.textAlign = 'center';
    ctx.font = `700 40px ${display}`;
    ctx.fillText(translate(locale, 'podiumImageMore', { count: overflow }), SIZE / 2, top + shown.length * (rowHeight + gap) + rowHeight / 2 + 14);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = token('--muted');
  ctx.font = `600 30px ${body}`;
  ctx.fillText('TapQuiz', SIZE / 2, SIZE - 50);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('empty image'))), 'image/png'));
}
