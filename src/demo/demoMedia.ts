/**
 * Media of the demo quizzes. Everything is a link to openly licensed or public-domain material, so the app bundle stays
 * small and each file keeps its author's credit (see docs/en/demo-quizzes.md and the list below, which a test keeps in
 * step with the quizzes). Wikimedia Commons thumbnails are used where a smaller picture does the job.
 */
const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons';

export type DemoMediaCredit = {
  /** The link the quizzes use (or, for YouTube, the video id). */
  source: string;
  title: string;
  author: string;
  license: string;
  page: string;
};

export const KOALA_CLIMBING_IMAGE = `${COMMONS}/4/49/Koala_climbing_tree.jpg`;
export const KOALA_WALKING_IMAGE = `${COMMONS}/thumb/9/90/Koala_in_Zoo_Duisburg.jpg/960px-Koala_in_Zoo_Duisburg.jpg`;
export const KOALA_JOEY_IMAGE = `${COMMONS}/thumb/5/51/Koalas_%28Phascolarctos_cinereus%29_female_and_joey_Mount_Lofty.jpg/960px-Koalas_%28Phascolarctos_cinereus%29_female_and_joey_Mount_Lofty.jpg`;
export const KOALA_MOTION_VIDEO = `${COMMONS}/c/c1/Koala_in_motion.webm`;
export const BEAVER_TEETH_IMAGE = `${COMMONS}/thumb/1/1d/Castor_dents-haye.jpg/960px-Castor_dents-haye.jpg`;
export const BEAVER_LODGE_IMAGE = `${COMMONS}/thumb/6/66/Beaver_lodge_%2853038675610%29.jpg/960px-Beaver_lodge_%2853038675610%29.jpg`;
export const BEAVER_DAM_IMAGE = `${COMMONS}/thumb/2/2d/Beaver_dam_on_river.jpg/960px-Beaver_dam_on_river.jpg`;
export const BEAVER_SWIMMING_IMAGE = `${COMMONS}/thumb/8/8c/BeaverSwimming.JPG/960px-BeaverSwimming.JPG`;

/** YouTube clips (embedded with the standard player; the owners allow embedding). */
export const YOUTUBE_KOALA_BELLOW = 'tM2oBCQDSKo';
export const YOUTUBE_KOALA_JOEY = 'dQzeQ4hTmJU';
export const YOUTUBE_KOALA_SOUND = 'kfc1qk1SIjE';
export const YOUTUBE_BEAVER_DAM = '_suz18bip0g';

const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;
const youtube = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export const DEMO_MEDIA_CREDITS: DemoMediaCredit[] = [
  { source: KOALA_CLIMBING_IMAGE, title: 'Koala climbing tree', author: 'Diliff', license: 'CC BY-SA 3.0', page: commons('Koala_climbing_tree.jpg') },
  { source: KOALA_WALKING_IMAGE, title: 'Koala in Zoo Duisburg', author: 'Till Niermann', license: 'CC BY 3.0', page: commons('Koala_in_Zoo_Duisburg.jpg') },
  { source: KOALA_JOEY_IMAGE, title: 'Koalas (Phascolarctos cinereus) female and joey Mount Lofty', author: 'Charles J. Sharp', license: 'CC BY-SA 4.0', page: commons('Koalas_(Phascolarctos_cinereus)_female_and_joey_Mount_Lofty.jpg') },
  { source: KOALA_MOTION_VIDEO, title: 'Koala in motion', author: 'CharlieBarbarossa', license: 'CC BY 3.0', page: commons('Koala_in_motion.webm') },
  { source: BEAVER_TEETH_IMAGE, title: 'Castor dents-haye', author: 'Sylvain Haye', license: 'CC BY-SA 3.0', page: commons('Castor_dents-haye.jpg') },
  { source: BEAVER_LODGE_IMAGE, title: 'Beaver lodge (53038675610)', author: 'U.S. Fish and Wildlife Service, Midwest Region (Courtney Celley)', license: 'Public domain', page: commons('Beaver_lodge_(53038675610).jpg') },
  { source: BEAVER_DAM_IMAGE, title: 'Beaver dam on river', author: 'Luther C. Goldman, U.S. Fish and Wildlife Service', license: 'Public domain', page: commons('Beaver_dam_on_river.jpg') },
  { source: BEAVER_SWIMMING_IMAGE, title: 'BeaverSwimming', author: 'ML5', license: 'Public domain', page: commons('BeaverSwimming.JPG') },
  { source: YOUTUBE_KOALA_BELLOW, title: 'LOUDEST Koala Bellow', author: 'Australian Reptile Park', license: 'Standard YouTube licence (embedded)', page: youtube(YOUTUBE_KOALA_BELLOW) },
  { source: YOUTUBE_KOALA_JOEY, title: 'Koala Joey in Mums Pouch', author: 'Australian Reptile Park', license: 'Standard YouTube licence (embedded)', page: youtube(YOUTUBE_KOALA_JOEY) },
  { source: YOUTUBE_KOALA_SOUND, title: 'Koala Sound', author: 'All Things Australia', license: 'Standard YouTube licence (embedded)', page: youtube(YOUTUBE_KOALA_SOUND) },
  { source: YOUTUBE_BEAVER_DAM, title: 'A Beaver Builds a Dam (Cutaway Time-Lapse)', author: 'Cutaway Nature', license: 'Standard YouTube licence (embedded)', page: youtube(YOUTUBE_BEAVER_DAM) },
];
