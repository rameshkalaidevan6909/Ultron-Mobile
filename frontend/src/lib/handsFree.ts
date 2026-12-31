export type AutoStartMicInput = {
  autoListen: boolean;
  wakeWord?: boolean;
  tourOpen: boolean;
  onPhone: boolean;
  alreadyAttempted: boolean;
  micActive: boolean;
  setupOpen?: boolean;
  appLocked?: boolean;
};

/**
 * Decide whether the HUD should automatically open the microphone on mount or
 * when returning from setup/tour/lock. Uses `alreadyAttempted` so a manual
 * mute/stop by the user is respected for the rest of the session.
 */
export function shouldAutoStartMic({
  autoListen,
  wakeWord = false,
  tourOpen,
  alreadyAttempted,
  micActive,
  setupOpen = false,
  appLocked = false,
}: AutoStartMicInput): boolean {
  if (!autoListen && !wakeWord) return false;
  if (tourOpen || setupOpen || appLocked || alreadyAttempted || micActive) return false;
  return true;
}

/**
 * Standby hint shown in the empty transcript area so new users know how to
 * talk either by hotkey/orb or with Hands-free enabled.
 */
export function transcriptStandbyHint(autoListen: boolean, wakeWord: boolean): string {
  if (autoListen || wakeWord) {
    return wakeWord
      ? 'Hands-free is on — say “Ultron”, then speak. You can also press Space or type below.'
      : 'Hands-free is on — speak anytime without pressing Space. You can also type below.';
  }
  return 'Press Space, tap the core, or enable Hands-free to speak. You can also type below.';
}
