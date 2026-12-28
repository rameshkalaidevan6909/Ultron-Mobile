import { describe, expect, it } from 'vitest';
import { AUTO_PILOT_PRESETS, looksLikePhoneTask, parseAutoPilotIntent } from './autopilot';

describe('autopilot engine', () => {
  it('parses English and Tamil/Tanglish Auto-Pilot voice commands', () => {
    expect(parseAutoPilotIntent('auto pilot on')).toEqual({ type: 'on' });
    expect(parseAutoPilotIntent('auto pilot on pannu')).toEqual({ type: 'on' });
    expect(parseAutoPilotIntent('ஆட்டோ பைலட் ஆன் பண்ணு')).toEqual({ type: 'on' });
    expect(parseAutoPilotIntent('auto pilot off pannu')).toEqual({ type: 'off' });
    expect(parseAutoPilotIntent('open auto pilot')).toEqual({ type: 'open' });
    expect(parseAutoPilotIntent('auto pilot: open YouTube and play Leo trailer')).toEqual({
      type: 'run',
      task: 'open YouTube and play Leo trailer',
    });
    expect(parseAutoPilotIntent('what is the weather')).toBeNull();
  });

  it('automatically detects multi-step phone tasks while keeping normal Q&A out', () => {
    expect(looksLikePhoneTask('Open YouTube and play AR Rahman hits')).toBe(true);
    expect(looksLikePhoneTask('YouTube open panni Leo trailer podu')).toBe(true);
    expect(looksLikePhoneTask('WhatsApp-la Amma ku hi anuppu')).toBe(true);
    expect(looksLikePhoneTask('Search for wireless earbuds on Amazon')).toBe(true);
    expect(looksLikePhoneTask('Order biryani on Swiggy')).toBe(true);
    expect(looksLikePhoneTask('Tap the first result')).toBe(true);

    expect(looksLikePhoneTask('Who is the prime minister of India?')).toBe(false);
    expect(looksLikePhoneTask('Explain quantum computing simply')).toBe(false);
    expect(looksLikePhoneTask('Good morning')).toBe(false);
  });

  it('ships ready-to-launch mission presets', () => {
    expect(AUTO_PILOT_PRESETS.length).toBeGreaterThanOrEqual(6);
  });
});
