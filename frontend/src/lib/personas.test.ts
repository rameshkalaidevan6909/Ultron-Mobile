import { describe, expect, it } from 'vitest';
import { PERSONAS, PERSONA_KEYS, personaPrompt, resolvePersona } from './personas';

describe('personas', () => {
  it('provides pure Ultron modes without Jarvis', () => {
    expect(PERSONA_KEYS).toEqual(['ultron', 'nanban', 'coder', 'custom']);
    expect(PERSONAS.ultron.short).toBe('Ultron');
    expect(PERSONAS.nanban.prompt).toMatch(/Tamil/i);
    expect(PERSONAS.coder.prompt).toMatch(/software engineer/i);
  });

  it('migrates legacy jarvis and unknown personas safely back to ultron', () => {
    expect(resolvePersona('jarvis')).toBe('ultron');
    expect(resolvePersona('invalid')).toBe('ultron');
    expect(resolvePersona(undefined)).toBe('ultron');
  });

  it('uses custom instructions when custom persona is chosen and falls back if blank', () => {
    expect(personaPrompt('custom', 'Speak like a tactical commander.')).toBe('Speak like a tactical commander.');
    expect(personaPrompt('custom', '   ')).toBe(PERSONAS.ultron.prompt);
  });
});
