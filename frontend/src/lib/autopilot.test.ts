import { describe, expect, it } from 'vitest';
import { AUTO_PILOT_PRESETS, looksLikePhoneTask, parseAutoPilotIntent, parseQuickAppFallback } from './autopilot';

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
    expect(looksLikePhoneTask('Play Store la BGMI download pannu')).toBe(true);
    expect(looksLikePhoneTask('WiFi on pannu')).toBe(true);
    expect(looksLikePhoneTask('Tap the first result')).toBe(true);

    expect(looksLikePhoneTask('Who is the prime minister of India?')).toBe(false);
    expect(looksLikePhoneTask('Explain quantum computing simply')).toBe(false);
    expect(looksLikePhoneTask('Good morning')).toBe(false);
  });

  it('builds instant zero-key fallback commands for common Tamil/Tanglish/English app actions', () => {
    expect(parseQuickAppFallback('YouTube la Leo trailer podu')).toEqual({ action: 'appsearch', text: 'youtube|Leo trailer' });
    expect(parseQuickAppFallback('Play Store la BGMI download pannu')).toEqual({ action: 'appsearch', text: 'playstore|BGMI' });
    expect(parseQuickAppFallback('Amazon la iPhone price paaru')).toEqual({ action: 'appsearch', text: 'amazon|iPhone price' });
    expect(parseQuickAppFallback('Amma ku WhatsApp la hi anuppu')).toEqual({ action: 'whatsapp', text: 'Amma|hi' });
    expect(parseQuickAppFallback('Amma ku call pannu')).toEqual({ action: 'callcontact', text: 'Amma' });
    expect(parseQuickAppFallback('WiFi on pannu')).toEqual({ action: 'settings', text: 'wifi' });
    expect(parseQuickAppFallback('Instagram open panni reels paaru')).toEqual({ action: 'open', text: 'Instagram' });
  });

  it('ships ready-to-launch mission presets', () => {
    expect(AUTO_PILOT_PRESETS.length).toBeGreaterThanOrEqual(6);
  });
});
