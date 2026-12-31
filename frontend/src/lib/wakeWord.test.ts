import { describe, expect, it } from 'vitest';
import { hasWakeWord, matchWakeWord, wakeAck } from './wakeWord';

describe('matchWakeWord', () => {
  it('recognizes bare English, Tanglish, and Tamil wake calls without sending fake prompts', () => {
    for (const phrase of [
      'Ultron',
      'Hey Ultron',
      'OK Ultron!',
      'ultra',
      'Hey ultra',
      'altron',
      'ultran',
      'electron',
      'அல்ட்ரான்',
      'ஹேய் அல்ட்ரான்',
      'ஓகே அல்ட்ரா',
      'ஆல்ட்ரான்',
      'உல்ட்ரான்',
    ]) {
      const m = matchWakeWord(phrase);
      expect(m.matched, phrase).toBe(true);
      expect(m.bare, phrase).toBe(true);
      expect(m.command, phrase).toBe('');
      expect(hasWakeWord(phrase), phrase).toBe(true);
    }
  });

  it('extracts commands cleanly after English, phonetic, and Tamil wake words', () => {
    expect(matchWakeWord('Ultron, open YouTube')).toEqual({
      matched: true,
      command: 'open YouTube',
      bare: false,
    });
    expect(matchWakeWord('Hey ultra open whatsapp')).toEqual({
      matched: true,
      command: 'open whatsapp',
      bare: false,
    });
    expect(matchWakeWord('all tron call Amma')).toEqual({
      matched: true,
      command: 'call Amma',
      bare: false,
    });
    expect(matchWakeWord('அல்ட்ரான் யூடியூப் ஓபன் பண்ணு')).toEqual({
      matched: true,
      command: 'யூடியூப் ஓபன் பண்ணு',
      bare: false,
    });
    expect(matchWakeWord('ஹே அல்ட்ரான், எவ்வளவு மணி')).toEqual({
      matched: true,
      command: 'எவ்வளவு மணி',
      bare: false,
    });
    expect(matchWakeWord('Hey electron open maps')).toEqual({
      matched: true,
      command: 'open maps',
      bare: false,
    });
  });

  it('does not false-trigger on unrelated sentences or mid-sentence electron', () => {
    for (const phrase of [
      'open youtube now',
      'what is the weather today',
      'an electron orbits a nucleus',
      'தமிழ் பாட்டு போடு',
    ]) {
      const m = matchWakeWord(phrase);
      expect(m.matched, phrase).toBe(false);
      expect(m.bare, phrase).toBe(false);
      expect(hasWakeWord(phrase), phrase).toBe(false);
    }
  });

  it('returns Tamil or English crisp wake acknowledgement', () => {
    expect(wakeAck('ta-IN')).toBe('சொல்லுங்க');
    expect(wakeAck('en-IN')).toBe('Yes?');
    expect(wakeAck('en-US')).toBe('Yes?');
  });
});
