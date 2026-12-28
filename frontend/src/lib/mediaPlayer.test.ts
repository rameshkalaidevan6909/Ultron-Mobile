import { describe, expect, it } from 'vitest';
import { AMBIENT_CHANNELS, cleanTrackName, EQ_PRESET_KEYS, formatTime, parseMediaPlayerIntent } from './mediaPlayer';

describe('mediaPlayer utilities', () => {
  it('formats playback timestamps cleanly', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(225.9)).toBe('3:45');
    expect(formatTime(NaN)).toBe('0:00');
  });

  it('cleans local audio filenames into readable track titles', () => {
    expect(cleanTrackName('Anirudh_Vikram_Theme.mp3')).toBe('Anirudh Vikram Theme');
    expect(cleanTrackName('01__Cyber_Track.flac')).toBe('01 Cyber Track');
    expect(cleanTrackName('.mp3')).toBe('Untitled Track');
  });

  it('recognizes English and Tanglish media player voice commands', () => {
    expect(parseMediaPlayerIntent('open media player')).toEqual({ type: 'open' });
    expect(parseMediaPlayerIntent('paatu player open pannu')).toEqual({ type: 'open' });
    expect(parseMediaPlayerIntent('play synthwave')).toEqual({ type: 'ambient', channel: 'synthwave' });
    expect(parseMediaPlayerIntent('lofi podu')).toEqual({ type: 'ambient', channel: 'lofi_rain' });
    expect(parseMediaPlayerIntent('mazhai sound podu')).toEqual({ type: 'ambient', channel: 'lofi_rain' });
    expect(parseMediaPlayerIntent('play stark pulse')).toEqual({ type: 'ambient', channel: 'stark_pulse' });
    expect(parseMediaPlayerIntent('focus music podu')).toEqual({ type: 'ambient', channel: 'deepfocus' });
    expect(parseMediaPlayerIntent('what is the weather')).toBeNull();
  });

  it('exposes 4 offline ambient channels and 5 EQ presets', () => {
    expect(AMBIENT_CHANNELS.length).toBe(4);
    expect(EQ_PRESET_KEYS).toEqual(['flat', 'bass', 'cyber', 'vocal', 'night']);
  });
});
