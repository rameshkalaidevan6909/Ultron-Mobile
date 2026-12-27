/** Hindi words people type or say in Latin letters. None of them is an English word. */
const HINGLISH =
  /\b(kya|kyu|kyun|kyon|hai|hain|nahi|nahin|mujhe|mera|meri|mere|tum|tumhara|aap|aapka|kaise|kaisa|kaun|kahan|kab|karo|karna|kar|raha|rahi|rahe|batao|bata|chahiye|accha|acha|theek|thik|haan|abhi|yaar|bhai|kitna|kitne|aur|mein|hoon|gaya|dikhao|chalao|kholo|bolo|suno|aaj|kal|mausam)\b/gi;

/** Tamil words people type or say in Latin letters (Tanglish). None of them is an English word. */
const TANGLISH =
  /\b(vanakkam|epdi|eppadi|enna|pannu|pannunga|sollu|sollunga|vaanga|ponga|iruku|irukku|illa|illai|venum|vendum|nandri|evlo|evvalavu|enga|eppo|yaaru|kodu|kudu|paaru|kelu|pesu|podu|vaikkanum|kaattu|thira|neram|mazhai|nalla|romba|konjam|machan|thala|ennaiku|innaiku|naalaiku)\b/gi;

/** Is this sentence Hindi? One Hindi name in an English sentence doesn't make it Hindi. */
export function isHindi(text: string): boolean {
  const words = text.match(/[\p{L}\p{M}]+/gu) ?? [];
  const deva = words.filter((w) => /[\u0900-\u097f]/.test(w)).length;
  return deva > 0 && deva >= words.length / 3;
}

/** Is this sentence Tamil? One Tamil word in an English sentence doesn't make it Tamil. */
export function isTamil(text: string): boolean {
  const words = text.match(/[\p{L}\p{M}]+/gu) ?? [];
  const tamil = words.filter((w) => /[\u0b80-\u0bff]/.test(w)).length;
  return tamil > 0 && tamil >= words.length / 3;
}

/** The rule for which language to answer in. brief: for Gemma on the phone, which reads its rules slowly. */
export function replyLanguage(lang: string, brief = false): string {
  if (lang === 'pt-BR') return 'Always reply in Brazilian Portuguese, whatever language the request is in. Address the user as "senhor".';
  if (lang === 'es-ES') return 'Always reply in Spanish, whatever language the request is in. Say titles like "sir" in Spanish too.';
  if (lang === 'hi-IN') return 'Reply in simple spoken Hindi written in Devanagari script (keep English tech words in Latin letters).';
  if (lang === 'ta-IN') return 'Reply in simple spoken Tamil written in Tamil script (keep English tech words in Latin letters).';
  if (brief) return 'Reply in English, in Devanagari for Hindi, or in Tamil script for Tamil.';
  // Hindi/Tamil in Latin letters ("haan sir", "epdi iruka") goes to the English voice and comes out mangled.
  return (
    'Reply in English. If the user speaks Hindi or Hinglish, reply in simple Hindi written in Devanagari script. ' +
    'If the user speaks Tamil or Tanglish, reply in simple spoken Tamil written in Tamil script ' +
    '(keep English tech words in Latin letters). Never write Hindi or Tamil words in Latin letters: the voice cannot say them.'
  );
}

/** Added to the rules for one answer: the language of what was just said, so earlier talk in another one doesn't decide. */
export function replyIn(said: string, lang: string): string {
  if (!/^en/.test(lang)) return ''; // the others are chosen in Settings
  const words = said.match(/[\p{L}\p{M}]+/gu) ?? [];
  if (!words.length) return '';
  const tanglish = said.match(TANGLISH)?.length ?? 0;
  if (isTamil(said) || (tanglish >= 2 && tanglish >= words.length / 4) || (tanglish === 1 && words.length <= 3))
    return ' The user just spoke Tamil: answer this in simple spoken Tamil, in Tamil script.';
  const hinglish = said.match(HINGLISH)?.length ?? 0;
  if (isHindi(said) || (hinglish >= 2 && hinglish >= words.length / 4) || (hinglish === 1 && words.length <= 3))
    return ' The user just spoke Hindi: answer this in simple Hindi, in Devanagari script.';
  if (words.some((w) => /[^\p{Script=Latin}\p{M}\u0900-\u097f\u0b80-\u0bff]/u.test(w))) return ' Answer in the language of the user’s last message.';
  return ' The user just spoke English: answer this in English only, whatever language was used earlier.';
}
