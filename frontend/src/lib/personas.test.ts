import { describe, expect, it } from 'vitest';
import { PERSONAS, PERSONA_KEYS, personaPrompt, resolvePersona } from './personas';

describe('personas', () => {
  it('provides 5 distinct personas including Tamil Nanban and Custom', () => {
    expect(PERSONA_KEYS).toEqual(['ultron', 'jarvis', 'nanban', 'coder', 'custom']);
    expect(PERSONAS.nanban.prompt).toMatch(/Tamil/i);
    expect(PERSONAS.coder.prompt).toMatch(/software engineer/i);
  });

  it('resolves unknown personas safely back to ultron', () => {
    expect(resolvePersona('jarvis')).toBe('jarvis');
    expect(resolvePersona('invalid')).toBe('ultron');
    expect(resolvePersona(undefined)).toBe('ultron');
  });

  it('uses custom instructions when custom persona is chosen and falls back if blank', () => {
    expect(personaPrompt('custom', 'Speak like a pirate captain.')).toBe('Speak like a pirate captain.');
    expect(personaPrompt('custom', '   ')).toBe(PERSONAS.ultron.prompt);
  });
});
