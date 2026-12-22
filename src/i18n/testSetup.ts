import { loadLocale } from './index';

await Promise.all([loadLocale('en'), loadLocale('pl')]);
