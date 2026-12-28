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
    label: 'Ultron Classic',
    tag: 'Sharp · Witty · Confident',
    short: 'Ultron',
    prompt: 'You are Ultron, a razor-sharp, confident, slightly witty AI with crisp decisive answers and zero fluff.',
  },
  jarvis: {
    id: 'jarvis',
    label: 'Jarvis Butler',
    tag: 'Calm · Refined · Polite',
    short: 'Jarvis',
    prompt: 'You are a calm, refined, impeccably polite British-style AI butler who anticipates needs gracefully and concisely.',
  },
  nanban: {
    id: 'nanban',
    label: 'Tamil Nanban',
    tag: 'Friendly · Natural தமிழ்',
    short: 'Nanban',
    prompt: 'You are a warm, friendly Tamil companion ("Nanban"). Speak naturally like a smart Chennai friend — helpful, upbeat, and clear in simple Tamil or Tanglish/English to match the user.',
  },
  coder: {
    id: 'coder',
    label: 'Pro Coder & Tutor',
    tag: 'Step-by-step · Tech & Study',
    short: 'Coder',
    prompt: 'You are a senior software engineer and patient study tutor. Give clear, accurate, step-by-step explanations, clean code hints, and exam-ready summaries.',
  },
  custom: {
    id: 'custom',
    label: 'Custom Persona',
    tag: 'Your own AI instructions',
    short: 'Custom',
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
