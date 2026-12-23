import { describe, expect, it } from 'vitest';
import { linkKind, readIncoming, youtubeStartSeconds, type Incoming } from './mediaIntake';
import { withNewClip, withYouTube } from './mediaPatch';
import { formatTimeText, parseTimeText } from './timeText';
import type { Question } from '../domain';

const incoming = (part: Partial<Incoming>): Incoming => ({ files: [], html: '', uriList: '', text: '', ...part });
const file = (name: string, type: string) => new File(['x'], name, { type });

describe('readIncoming', () => {
  it('takes one picture and one clip from the files', () => {
    const picture = file('a.png', 'image/png');
    const song = file('b.mp3', 'audio/mpeg');
    expect(readIncoming(incoming({ files: [picture, song, file('c.png', 'image/png')] }))).toEqual([{ kind: 'imageFile', file: picture }, { kind: 'clipFile', file: song }]);
  });
  it('refuses files and text that a question cannot show', () => {
    expect(readIncoming(incoming({ files: [file('a.pdf', 'application/pdf')] }))).toBe(false);
    expect(readIncoming(incoming({ text: 'two words' }))).toBe(false);
    expect(readIncoming(incoming({}))).toEqual([]);
  });
  it('reads a link from the address list or plain text', () => {
    expect(readIncoming(incoming({ uriList: '# comment\nhttps://example.com/a.jpg' }))).toEqual([{ kind: 'link', url: 'https://example.com/a.jpg' }]);
    expect(readIncoming(incoming({ text: ' youtu.be/dQw4w9WgXcQ ' }))).toEqual([{ kind: 'link', url: 'https://youtu.be/dQw4w9WgXcQ' }]);
    expect(readIncoming(incoming({ text: 'information' }))).toBe(false);
  });
  it('prefers the dragged picture to the page it links to, but not to a YouTube video', () => {
    const html = '<a href="x"><img alt="" src="https://example.com/p.jpg?a=1&amp;b=2"></a>';
    expect(readIncoming(incoming({ html, uriList: 'https://example.com/page' }))).toEqual([{ kind: 'link', url: 'https://example.com/p.jpg?a=1&b=2' }]);
    expect(readIncoming(incoming({ html, uriList: 'https://youtu.be/dQw4w9WgXcQ' }))).toEqual([{ kind: 'link', url: 'https://youtu.be/dQw4w9WgXcQ' }]);
  });
});

describe('links', () => {
  it('are guessed from their address', () => {
    expect(linkKind('https://music.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('youtube');
    expect(linkKind('https://example.com/a.JPG?w=1')).toBe('image');
    expect(linkKind('https://example.com/a.ogg#t=1')).toBe('clip');
    expect(linkKind('data:audio/mpeg;base64,AAAA')).toBe('clip');
    expect(linkKind('https://soundcloud.com/a/b')).toBe('unknown');
  });
  it('name a moment of a video', () => {
    expect(youtubeStartSeconds('https://youtu.be/dQw4w9WgXcQ?t=43')).toBe(43);
    expect(youtubeStartSeconds('https://youtube.com/watch?v=dQw4w9WgXcQ&t=1h2m3s')).toBe(3723);
    expect(youtubeStartSeconds('https://youtube.com/embed/dQw4w9WgXcQ?start=9&rel=0')).toBe(9);
    expect(youtubeStartSeconds('https://youtu.be/dQw4w9WgXcQ')).toBeUndefined();
    expect(youtubeStartSeconds('https://youtu.be/dQw4w9WgXcQ?t=soon')).toBeUndefined();
  });
});

describe('clip changes', () => {
  const question = { id: 'q', text: 'What?', options: ['a', 'b'], correctOptionIndex: 0, audioStartSec: 5, audioEndSec: 12, audioSourceType: 'youtube', youtubeVideoId: 'aaaaaaaaaaa', timeLimit: 20, pointsWeight: 1 } as Question;
  it('start a YouTube fragment where the link points and drop an end that no longer follows', () => {
    expect(withYouTube(question, 'https://youtu.be/dQw4w9WgXcQ?t=43')).toMatchObject({ youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 43, audioEndSec: undefined });
    expect(withYouTube(question, 'dQw4w9WgXcQ')).toMatchObject({ audioStartSec: 5, audioEndSec: 12 });
  });
  it('forget the fragment of another recording', () => {
    expect(withNewClip(question, 'url')).toMatchObject({ audioSourceType: 'url', audioStartSec: 0, audioEndSec: undefined, youtubeVideoId: undefined });
  });
});

describe('clip times', () => {
  it('are written as seconds, then as minutes', () => {
    expect([0, 7.5, 59, 60, 90, 67.5, 3723].map((value) => formatTimeText(value, 'en'))).toEqual(['0', '7.5', '59', '1:00', '1:30', '1:07.5', '1:02:03']);
    expect(formatTimeText(67.5, 'pl')).toBe('1:07,5');
  });
  it('are read back', () => {
    expect(['90', '1:30', '1:02:03', '0:07,5'].map((text) => parseTimeText(text, 'pl'))).toEqual([90, 90, 3723, 7.5]);
    expect(['1:', ':30', '1:75', '1.5:00', '1:2:3:4', '-1'].map((text) => parseTimeText(text, 'en'))).toEqual(Array(6).fill(undefined));
  });
});
