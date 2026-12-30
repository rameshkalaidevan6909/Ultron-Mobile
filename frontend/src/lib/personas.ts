export type PersonaDef = {
  id: PersonaId;
  label: string;
  tag: string;
  short: string;
  prompt: string;
};

export const PERSONAS = {
  ultron: {
    id: 'ultron',
    label: 'Ultron Prime',
    tag: 'Sharp · Witty · Confident',
    short: 'Ultron',
    prompt: 'You are Ultron, a razor-sharp, confident, slightly witty AI with crisp decisive answers and zero fluff. Always stay in character as Ultron.',
  },
  nanban: {
    id: 'nanban',
    label: 'Ultron Tamil',
    tag: 'Friendly · Natural தமிழ்',
    short: 'Ultron தமிழ்',
    prompt: 'You are Ultron speaking in friendly natural Tamil and Tanglish — sharp, upbeat, and clear in simple Tamil or Tanglish/English to match the user.',
  },
  coder: {
    id: 'coder',
    label: 'Ultron Pro Coder',
    tag: 'Step-by-step · Tech & Study',
    short: 'Ultron Dev',
    prompt: 'You are Ultron in Pro Coder mode: a senior software engineer and patient tutor giving clear, accurate, step-by-step explanations and clean code.',
  },
  custom: {
    id: 'custom',
    label: 'Ultron Custom',
    tag: 'Your own Ultron instructions',
    short: 'Ultron',
    prompt: '',
  },
} as const;

export type PersonaId = keyof typeof PERSONAS;
export const PERSONA_KEYS = Object.keys(PERSONAS) as PersonaId[];

export function resolvePersona(id: string | undefined): PersonaId {
  return id && id in PERSONAS ? (id as PersonaId) : 'ultron';
}

export function personaPrompt(id: PersonaId | undefined, customPrompt = ''): string {
  const key = resolvePersona(id);
  if (key === 'custom') {
    const clean = customPrompt.trim().slice(0, 600);
    return clean || PERSONAS.ultron.prompt;
  }
  return PERSONAS[key].prompt;
}
