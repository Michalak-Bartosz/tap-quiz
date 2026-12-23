import type { WalkName } from '../registry';
import type { Walk } from '../stage';
import { buttons } from './buttons';
import { buzzer } from './buzzer';
import { editor } from './editor';
import { entry } from './entry';
import { kinds } from './kinds';
import { library } from './library';
import { media } from './media';
import { practice } from './practice';
import { recovery } from './recovery';
import { room } from './room';
import { teams } from './teams';
import { turns } from './turns';

export const WALKS: Record<WalkName, Walk> = { library, editor, entry, practice, room, recovery, kinds, teams, buzzer, turns, media, buttons };
