import { type Team } from '../domain';
import { TEAM_PALETTE } from './constants';

export function makeTeams(count: number): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `team-${index + 1}`,
    name: TEAM_PALETTE[index].name,
    color: TEAM_PALETTE[index].color,
  }));
}
