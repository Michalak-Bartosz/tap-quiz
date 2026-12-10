import { describe, expect, it } from 'vitest';
import { containsProfanity, nicknameKey } from './nicknameFilter';

describe('containsProfanity', () => {
  it.each([
    'Dick', 'Dickens', 'Scunthorpe', 'Nazimova', 'Kamila', 'Sebastian', 'Shiitake', 'Niger', 'Nigeria', 'Slutsky', 'Hancock',
    'Assassin', 'Cocktail', 'Class', 'Ola', 'Zdzisław', 'Kurowski', 'Jebediah', 'Pedro', 'Wojtek 7', 'Anna-Maria', 'Bishop',
    'Dupont', 'Chu', 'Fagan', 'Fagin', 'Pizza', 'Cipriani',
  ])('lets the real name or word %s through', (name) => {
    expect(containsProfanity(name)).toBe(false);
  });

  it.each([
    'Kurwa123', 'f_u_c_k', 'Sh1t', 'f u c k', 's h i t', 'fuuuuck', 'FuckYou', 'xXfuckXx', '$hit', 'sh!t', 'Sh1iit', 'sluts',
    'Pierdolony', 'jeb@c', 'ch.u.j', 'ＦＵＣＫ', 'kurwa', 'ЅHIT', 'ѕhit', 'Nazi', 'n4zi', 'asshole', 'Bitch', 'Pizdec', 'Dziwka', 'Huj',
  ])('blocks %s', (name) => {
    expect(containsProfanity(name)).toBe(true);
  });
});

describe('nicknameKey', () => {
  it('treats case, accents, spacing and lookalike letters as the same name', () => {
    const key = nicknameKey('Ola');
    expect(nicknameKey('OLA')).toBe(key);
    expect(nicknameKey('Оlа')).toBe(key); // Cyrillic о and а
    expect(nicknameKey('o l a')).toBe(key);
    expect(nicknameKey('Ola​')).toBe(key);
    expect(nicknameKey('Zoë')).toBe(nicknameKey('Zoe'));
    expect(nicknameKey('Łukasz')).toBe(nicknameKey('Lukasz'));
    expect(nicknameKey('Ola2')).not.toBe(key);
  });
});

describe('nicknameInitial', () => {
  it('keeps an emoji whole instead of cutting a surrogate pair', async () => {
    const { nicknameInitial } = await import('./nicknameFilter');
    expect(nicknameInitial('ola')).toBe('O');
    expect(nicknameInitial('😀 Emoji')).toBe('😀');
    expect(nicknameInitial('👨‍👩‍👧 Family')).toBe('👨‍👩‍👧');
    expect(nicknameInitial('')).toBe('');
  });
});
