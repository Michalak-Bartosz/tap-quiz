import { describe, expect, it } from 'vitest';
import { clipOrigin, jamendoStream, readLink, readWikimediaRedirect, wikimediaRedirect } from './linkService';

const ID = 'dQw4w9WgXcQ';

describe('reading a link', () => {
  it('knows YouTube links, with or without the protocol', () => {
    for (const link of [`https://youtu.be/${ID}`, `youtu.be/${ID}`, `https://music.youtube.com/watch?v=${ID}`]) {
      expect(readLink(link)).toEqual({ service: 'youtube' });
    }
    expect(readLink('https://www.youtube.com/@somebody')).toEqual({ service: 'wrongPage', page: 'youtube' });
    expect(readLink('information')).toEqual({ service: 'file' });
  });

  it('reads back the redirect it makes to a wiki file', () => {
    const redirect = wikimediaRedirect('pl.wikipedia.org', 'Plik:Wawel zamek.ogv');
    expect(readWikimediaRedirect(redirect)).toEqual({ host: 'pl.wikipedia.org', title: 'File:Wawel zamek.ogv' });
    for (const other of [`${redirect}?width=300`, 'https://commons.wikimedia.org/wiki/File:Bell.ogg', 'https://example.com/wiki/Special:FilePath/Bell.ogg']) {
      expect(readWikimediaRedirect(other)).toBeNull();
    }
  });

  it('finds the file behind a Wikimedia or Wikipedia page', () => {
    const commons = { service: 'wikimedia', host: 'commons.wikimedia.org' };
    expect(readLink('https://commons.wikimedia.org/wiki/File:Big_bell.ogg')).toEqual({ ...commons, title: 'File:Big_bell.ogg' });
    expect(readLink('commons.wikimedia.org/wiki/File:%C5%81%C3%B3d%C5%BA.jpg?uselang=pl')).toEqual({ ...commons, title: 'File:Łódź.jpg' });
    expect(readLink('https://commons.wikimedia.org/wiki/Special:FilePath/Big_bell.ogg?width=1280')).toEqual({ ...commons, title: 'File:Big_bell.ogg' });
    expect(readLink('https://pl.wikipedia.org/wiki/Koala#/media/Plik:Koala.jpg')).toEqual({ service: 'wikimedia', host: 'pl.wikipedia.org', title: 'Plik:Koala.jpg' });
    expect(readLink('https://pl.wikipedia.org/wiki/Koala')).toEqual({ service: 'wrongPage', page: 'wikimedia' });
    expect(readLink('https://commons.wikimedia.org/wiki/Category:Koalas')).toEqual({ service: 'wrongPage', page: 'wikimedia' });
    expect(readLink('https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg')).toEqual({ service: 'file' });
  });

  it('finds a Jamendo track', () => {
    for (const link of ['https://www.jamendo.com/track/1848357/manana', 'jamendo.com/pl/track/1848357', jamendoStream('1848357')]) {
      expect(readLink(link)).toEqual({ service: 'jamendo', trackId: '1848357' });
    }
    expect(readLink('https://www.jamendo.com/artist/5/both')).toEqual({ service: 'wrongPage', page: 'jamendo' });
  });

  it('finds a SoundCloud track and leaves out what tracks the sharer', () => {
    for (const link of ['https://soundcloud.com/a/b?si=1&utm_source=x', 'soundcloud.com/a/b', 'https://m.soundcloud.com/a/b#t=0:12']) {
      expect(readLink(link)).toEqual({ service: 'soundcloud', url: 'https://soundcloud.com/a/b' });
    }
    expect(readLink('https://soundcloud.com/a/b/s-Xyz12')).toEqual({ service: 'soundcloud', url: 'https://soundcloud.com/a/b/s-Xyz12' });
    expect(readLink('https://on.soundcloud.com/AbC1')).toEqual({ service: 'soundcloud', url: 'https://on.soundcloud.com/AbC1' });
    for (const link of ['https://soundcloud.com/a', 'https://soundcloud.com/a/sets', 'https://soundcloud.com/a/sets/b']) {
      expect(readLink(link)).toEqual({ service: 'wrongPage', page: 'soundcloud' });
    }
  });

  it('names a service it cannot play, but not a file that sits on its domain', () => {
    expect(readLink('https://open.spotify.com/track/abc')).toEqual({ service: 'unsupported', name: 'Spotify' });
    expect(readLink('https://drive.google.com/file/d/abc/view')).toEqual({ service: 'unsupported', name: 'Google Drive' });
    expect(readLink('https://cdn.vimeo.com/clip.mp4')).toEqual({ service: 'file' });
    expect(readLink('https://example.com/play?id=1')).toEqual({ service: 'file' });
    expect(readLink('https://notspotify.example/track')).toEqual({ service: 'file' });
  });
});

describe('where a stored clip comes from', () => {
  it('names the service and links back to its page', () => {
    expect(clipOrigin('youtube', ID)).toMatchObject({ kind: 'youtube', href: `https://www.youtube.com/watch?v=${ID}` });
    expect(clipOrigin('url', jamendoStream('7'))).toEqual({ kind: 'jamendo', name: 'jamendo.com/track/7', href: 'https://www.jamendo.com/track/7' });
    expect(clipOrigin('url', 'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Big_bell.ogg/Big_bell.ogg.mp3'))
      .toEqual({ kind: 'wikimedia', name: 'Big_bell.ogg', href: 'https://commons.wikimedia.org/wiki/File:Big_bell.ogg' });
    expect(clipOrigin('url', 'https://upload.wikimedia.org/wikipedia/commons/c/c8/%C5%BBaba.ogg')).toMatchObject({ kind: 'wikimedia', name: 'Żaba.ogg' });
    expect(clipOrigin('url', 'https://example.com/a%20b.mp3')).toEqual({ kind: 'link', name: 'example.com/a b.mp3', href: 'https://example.com/a%20b.mp3' });
    expect(clipOrigin('base64', 'data:audio/mpeg;base64,AAAA')).toEqual({ kind: 'data', name: 'data:audio/mpeg;base64,' });
    // An imported quiz can hold anything; it is shown, never turned into a link.
    expect(clipOrigin('url', 'javascript:alert(1)')).toEqual({ kind: 'link', name: 'javascript:alert(1)' });
  });
});
