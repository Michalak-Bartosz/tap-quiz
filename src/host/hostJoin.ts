import { QUIZ_LANGUAGES, type QuizLanguage, sanitizeNickname, type Player, type RoomSnapshot, type Team } from '../domain';
import { answersFromClipStart } from '../media/clipAnswerWindow';
import { countRoundAnswers } from '../game/roomSnapshots';
import { nicknameKey } from '../game/nicknameFilter';
import { containsProfanity, DEFAULT_ROOM_OPTIONS, MAX_ROOM_PLAYERS } from '../game/roomOptions';

type JoinRejection = {
  errorCode: string;
  errorMessage: string;
  /** Close the connection after the error is sent (false when the Player can simply retry). */
  closeAfterSend: boolean;
};

/** How many Players each team has: what a joining Player needs to pick a team that is still within the balance. */
export function teamCountsOf(snapshot: Pick<RoomSnapshot, 'teams' | 'players'>): Array<{ teamId: string; count: number }> {
  return snapshot.teams.map((team) => ({
    teamId: team.id,
    count: snapshot.players.filter((person) => person.teamId === team.id).length,
  }));
}

export type JoinDecision = { ok: true; player: Player } | ({ ok: false } & JoinRejection);

type JoinRequest = {
  type: string;
  sessionToken?: unknown;
  nickname?: unknown;
  selectedTeamId?: unknown;
  language?: unknown;
};

const languageOf = (value: unknown): QuizLanguage | undefined =>
  QUIZ_LANGUAGES.find((language) => language === value);

const reject = (errorCode: string, errorMessage: string, closeAfterSend = true): JoinDecision =>
  ({ ok: false, errorCode, errorMessage, closeAfterSend });

/**
 * In the lobby a Player whose phone dropped (closed tab, lost handshake) still sits in the roster, disconnected. Their
 * name must not block a fresh join under the same name, or the owner is locked out of their own nickname.
 */
function isLobbyGhost(snapshot: Pick<RoomSnapshot, 'phase'>, person: Pick<Player, 'connected' | 'noPhone'>): boolean {
  return snapshot.phase === 'LOBBY' && !person.connected && !person.noPhone;
}

/** The roster after `joined` enters: lobby ghosts that used the same name are replaced by the new Player. */
export function withJoinedPlayer(snapshot: RoomSnapshot, joined: Player): Player[] {
  const name = nicknameKey(joined.nickname);
  const replaced = (person: Player) => isLobbyGhost(snapshot, person) && nicknameKey(person.nickname) === name;
  // The button stays with its owner, whose phone came back under the same name.
  const button = snapshot.players.find((person) => replaced(person) && person.button)?.button;
  return [...snapshot.players.filter((person) => !replaced(person)), button ? { ...joined, button } : joined];
}

/** Decides whether a JOIN or RECONNECT request is admitted to the Room, without side effects. */
export function admitPlayer(snapshot: RoomSnapshot, message: JoinRequest, newId: () => string = () => crypto.randomUUID()): JoinDecision {
  if (message.type === 'RECONNECT') {
    const token = typeof message.sessionToken === 'string' ? message.sessionToken : '';
    const existing = snapshot.players.find((person) => person.token === token);
    const language = languageOf(message.language);
    return existing ? { ok: true, player: { ...existing, connected: true, ...(language ? { language } : {}) } } : reject('SESSION_NOT_FOUND', 'This player session has expired.');
  }
  const options = snapshot.options ?? DEFAULT_ROOM_OPTIONS;
  // Once the last question is scored the podium is fixed, so nobody can enter any more.
  const closed = snapshot.phase === 'FINAL_PODIUM' || Boolean(snapshot.finalPodium) ||
    (snapshot.phase !== 'LOBBY' && options.lockJoinAfterStart);
  if (closed) return reject('LOBBY_LOCKED', 'This Room has already started.');
  const pending = snapshot.pendingJoins ?? [];
  const cleanName = sanitizeNickname(typeof message.nickname === 'string' ? message.nickname : '');
  // A lobby ghost with the same name is replaced by the newcomer, so it must not count towards the limit.
  const roster = snapshot.players.filter((person) => !(isLobbyGhost(snapshot, person) && nicknameKey(person.nickname) === nicknameKey(cleanName)));
  if (roster.length + pending.length >= Math.min(options.maxPlayers, MAX_ROOM_PLAYERS)) return reject('ROOM_FULL', 'This Room is full.');
  if (cleanName.length < 2 || cleanName.length > 20) return reject('INVALID_NICKNAME', 'Use a name between 2 and 20 characters.');
  if (options.profanityFilter && containsProfanity(cleanName)) return reject('NICK_PROFANITY', 'Please choose a different name.');
  const taken = (name: string) => nicknameKey(name) === nicknameKey(cleanName);
  if (options.uniqueNicknames &&
    (snapshot.players.some((person) => taken(person.nickname) && !isLobbyGhost(snapshot, person)) ||
      pending.some((person) => taken(person.nickname)))) {
    return reject('NICK_DUPLICATE', 'That name is already in this Room.');
  }
  let team: Team | undefined;
  if (snapshot.teamMode) {
    const counts = snapshot.teams.map((candidate) => ({
      team: candidate,
      count: roster.filter((person) => person.teamId === candidate.id).length,
    }));
    if (snapshot.teamAssignment === 'MANUAL') {
      const selectedId = typeof message.selectedTeamId === 'string' ? message.selectedTeamId : '';
      const selected = counts.find((candidate) => candidate.team.id === selectedId);
      const minimum = Math.min(...counts.map((candidate) => candidate.count));
      if (!selected) return reject('TEAM_SELECTION_REQUIRED', 'Choose a team before joining.', false);
      if (selected.count + 1 > minimum + 1) {
        return reject('INVALID_TEAM', 'Choose a team that is still within the allowed balance.', false);
      }
      team = selected.team;
    } else {
      team = counts.sort((a, b) => a.count - b.count)[0]?.team;
    }
  }
  return {
    ok: true,
    player: {
      id: newId(),
      token: newId(),
      nickname: cleanName,
      score: 0,
      connected: true,
      teamId: team?.id,
      correctAnswers: 0,
      reactionMs: 0,
      ...(languageOf(message.language) ? { language: languageOf(message.language) } : {}),
    },
  };
}

/** Records a Player's answer on the snapshot. */
export function withPlayerAnswer(snapshot: RoomSnapshot, player: Player, option: number, timestamp: number, text?: string): RoomSnapshot {
  const answers = {
    ...snapshot.answers,
    [player.token]: {
      selectedOption: option,
      ...(text !== undefined ? { text } : {}),
      timestamp,
      // With the clock running from the start of the clip, an answer during the clip is timed like any other.
      answeredDuringAudioClip: snapshot.audioClipActive === true &&
        !answersFromClipStart(snapshot.quiz.questions[snapshot.questionIndex]),
    },
  };
  const players = snapshot.players.map((person) => person.id === player.id ? { ...person, lastAnswer: option, lastAnswerText: text } : person);
  return { ...snapshot, answers, players, roundAnswers: countRoundAnswers(players, answers) };
}
