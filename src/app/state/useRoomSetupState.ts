import { useState } from 'react';
import type { PlayerLanguageMode, QuizLanguage, Quiz, ScoringMode, TeamAssignmentMode } from '../../domain';
import { resolveQuizLanguage } from '../../domain';
import type { Locale } from '../../i18n';
import type { RoomOptions } from '../../game/roomOptions';
import { readRoomOptions } from '../storage';

/** What the Host chooses before opening a Room: teams, scoring, language and rules. */
export function useRoomSetupState(selectedQuiz: Quiz, locale: Locale) {
  const [teamMode, setTeamMode] = useState(false);
  const [teamCount, setTeamCount] = useState(3);
  const [teamAssignment, setTeamAssignment] = useState<TeamAssignmentMode>('MANUAL');
  const [scoringMode, setScoringMode] = useState<ScoringMode>('DYNAMIC');
  const [roomOptions, setRoomOptions] = useState<RoomOptions>(readRoomOptions);
  const [roomLanguageChoice, setRoomLanguage] = useState<QuizLanguage | null>(null);
  const [playerLanguage, setPlayerLanguage] = useState<PlayerLanguageMode>('OWN');
  const roomLanguage = resolveQuizLanguage(selectedQuiz, roomLanguageChoice ?? locale);
  return {
    teamMode, setTeamMode, teamCount, setTeamCount, teamAssignment, setTeamAssignment,
    scoringMode, setScoringMode, roomOptions, setRoomOptions, roomLanguage, setRoomLanguage,
    playerLanguage, setPlayerLanguage,
  };
}
