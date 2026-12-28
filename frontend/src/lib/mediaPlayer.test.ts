import { describe, expect, it } from 'vitest';
import {
  AMBIENT_CHANNELS,
  EQ_BANDS_HZ,
  EQ_PRESET_KEYS,
  cleanTrackName,
  extractYouTubeId,
  findBestLocalMatch,
  formatTime,
  getActiveSubtitleText,
  parseM3uPlaylist,
  parseMediaPlayerIntent,
  parseSubtitleCues,
} from './mediaPlayer';

describe('mediaPlayer utilities', () => {
  it('formats playback timestamps cleanly (including hours)', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(225.9)).toBe('3:45');
    expect(formatTime(3665)).toBe('1:01:05');
    expect(formatTime(NaN)).toBe('0:00');
  });

  it('cleans local media filenames into readable titles', () => {
    expect(cleanTrackName('Anirudh_Vikram_Theme.mp3')).toBe('Anirudh Vikram Theme');
    expect(cleanTrackName('01__Cyber_Track.flac')).toBe('01 Cyber Track');
    expect(cleanTrackName('Leo_Trailer_4K.mp4')).toBe('Leo Trailer 4K');
    expect(cleanTrackName('.mp3')).toBe('Untitled Media');
  });

  it('extracts YouTube video IDs from watch, short, live, and embed links', () => {
    expect(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeId('https://youtu.be/abcDEF12345?t=30')).toBe('abcDEF12345');
    expect(extractYouTubeId('https://www.youtube.com/shorts/xyz98765432')).toBe('xyz98765432');
    expect(extractYouTubeId('https://example.com/movie.mp4')).toBeNull();
  });

  it('parses SRT/VTT subtitles and looks up active cue with timing offset', () => {
    const srt = `1
00:00:01,000 --> 00:00:04,500
Hello <b>Ultron</b>

2
00:00:06,000 --> 00:00:09,000
Vanakkam Tamil`;
    const cues = parseSubtitleCues(srt);
    expect(cues).toHaveLength(2);
    expect(cues[0].text).toBe('Hello Ultron');
    expect(getActiveSubtitleText(cues, 2.0, 0)).toBe('Hello Ultron');
    expect(getActiveSubtitleText(cues, 5.0, 0)).toBe('');
    expect(getActiveSubtitleText(cues, 7.0, 1.0)).toBe('Vanakkam Tamil');
  });

  it('parses M3U playlists into playable streams', () => {
    const m3u = `#EXTM3U
#EXTINF:-1,Space Live TV
https://stream.example.com/space.m3u8
https://cdn.example.com/demo_clip.mp4`;
    const list = parseM3uPlaylist(m3u);
    expect(list).toEqual([
      { title: 'Space Live TV', url: 'https://stream.example.com/space.m3u8' },
      { title: 'demo clip', url: 'https://cdn.example.com/demo_clip.mp4' },
    ]);
  });

  it('matches spoken queries against local phone videos', () => {
    const items = [
      { id: 'vid-1', mediaId: 1, title: 'Leo_Trailer_4K.mp4', folder: 'Movies', durationMs: 120000, sizeBytes: 50_000_000, mime: 'video/mp4', mediaType: 'video' as const, url: 'http://127.0.0.1:9/1' },
      { id: 'vid-2', mediaId: 2, title: 'Beach_Trip_2026.mp4', folder: 'Camera', durationMs: 45000, sizeBytes: 12_000_000, mime: 'video/mp4', mediaType: 'video' as const, url: 'http://127.0.0.1:9/2' },
    ];
    expect(findBestLocalMatch('leo trailer', items)?.id).toBe('vid-1');
    expect(findBestLocalMatch('beach trip', items)?.id).toBe('vid-2');
    expect(findBestLocalMatch('interstellar', items)).toBeNull();
  });

  it('recognizes English, Tamil & Tanglish media, video search, and play commands', () => {
    expect(parseMediaPlayerIntent('open media player')).toEqual({ type: 'open', tab: 'audio' });
    expect(parseMediaPlayerIntent('video player open pannu')).toEqual({ type: 'open', tab: 'videos' });
    expect(parseMediaPlayerIntent('paatu player open pannu')).toEqual({ type: 'open', tab: 'audio' });
    expect(parseMediaPlayerIntent('play synthwave')).toEqual({ type: 'ambient', channel: 'synthwave' });
    expect(parseMediaPlayerIntent('lofi podu')).toEqual({ type: 'ambient', channel: 'lofi_rain' });
    expect(parseMediaPlayerIntent('mazhai sound podu')).toEqual({ type: 'ambient', channel: 'lofi_rain' });
    expect(parseMediaPlayerIntent('play stark pulse')).toEqual({ type: 'ambient', channel: 'stark_pulse' });
    expect(parseMediaPlayerIntent('focus music podu')).toEqual({ type: 'ambient', channel: 'deepfocus' });
    expect(parseMediaPlayerIntent('Leo trailer video play pannu')).toEqual({ type: 'playVideo', query: 'leo trailer', preferOnline: false });
    expect(parseMediaPlayerIntent('Tamil comedy video search pannu')).toEqual({ type: 'playVideo', query: 'tamil comedy', preferOnline: true, searchOnly: true });
    expect(parseMediaPlayerIntent('search Iron Man videos')).toEqual({ type: 'playVideo', query: 'iron man', preferOnline: true, searchOnly: true });
    expect(parseMediaPlayerIntent('play https://youtu.be/dQw4w9WgXcQ')).toEqual({ type: 'playUrl', url: 'https://youtu.be/dQw4w9WgXcQ' });
    expect(parseMediaPlayerIntent('what is the weather')).toBeNull();
  });

  it('exposes 4 offline ambient channels, 10-band EQ, and 10 presets', () => {
    expect(AMBIENT_CHANNELS.length).toBe(4);
    expect(EQ_BANDS_HZ.length).toBe(10);
    expect(EQ_PRESET_KEYS.length).toBe(10);
  });
});
