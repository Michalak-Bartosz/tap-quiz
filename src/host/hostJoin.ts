import { QUIZ_LANGUAGES, type QuizLanguage, sanitizeNickname, type Player, type RoomSnapshot, type Team } from '../domain';
import { answersFromClipStart } from '../media/clipAnswerWindow';
import { countRoundAnswers } from '../game/roomSnapshots';
import { nicknameKey } from '../game/nicknameFilter';
import { containsProfanity, DEFAULT_ROOM_OPTIONS, MAX_ROOM_PLAYERS } from '../game/roomOptions';
import { joiningLives, teamLivesLeft } from '../round/departedLives';
import { hasLives } from '../round/lives';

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
  device?: unknown;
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

/** Whether nobody new can enter: the podium is fixed once the last question is scored, and a Room may lock at its start. */
export function joinsClosed(snapshot: Pick<RoomSnapshot, 'phase' | 'finalPodium' | 'options'>): boolean {
  return snapshot.phase === 'FINAL_PODIUM' || Boolean(snapshot.finalPodium) ||
    (snapshot.phase !== 'LOBBY' && (snapshot.options ?? DEFAULT_ROOM_OPTIONS).lockJoinAfterStart);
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
  if (joinsClosed(snapshot)) return reject('LOBBY_LOCKED', 'This Room has already started.');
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
  // A team that has lost all its lives is out: whoever joins it only watches, already during the question that is open.
  const isOut = (candidate: Team) => hasLives(snapshot) && teamLivesLeft(snapshot, candidate.id) === 0;
  if (snapshot.teamMode) {
    if (snapshot.teamAssignment === 'MANUAL') {
      // Teams may differ in size: a team scores each question by those who played it, so a bigger one gains nothing by it.
      team = snapshot.teams.find((candidate) => candidate.id === message.selectedTeamId);
      if (!team) return reject('TEAM_SELECTION_REQUIRED', 'Choose a team before joining.', false);
    } else {
      const size = (candidate: Team) => roster.filter((person) => person.teamId === candidate.id).length;
      team = [...snapshot.teams].sort((a, b) => Number(isOut(a)) - Number(isOut(b)) || size(a) - size(b))[0];
    }
  }
  const device = typeof message.device === 'string' && message.device && message.device.length <= 64 ? message.device : undefined;
  return {
    ok: true,
    player: {
      id: newId(),
      token: newId(),
      nickname: cleanName,
      score: 0,
      connected: true,
      teamId: team?.id,
      // Between questions the lives stay unset, as for anybody new: the next question gives what the team has by then,
      // which a correction of the last result may still change.
      ...(team && isOut(team) && snapshot.phase === 'QUESTION_ACTIVE' ? { lives: 0 } : {}),
      ...joiningLives(snapshot, { nickname: cleanName, device, teamId: team?.id }),
      ...(device ? { device } : {}),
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

/** Which page sent each connection's JOIN or RECONNECT: tells a second tab of one Player from the same tab connecting again. */
export const connectionTabs = new WeakMap<object, string>();
