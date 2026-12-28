import { addPluginListener, invoke } from '@tauri-apps/api/core';
import { onPhone } from './phone';

export type OverlayState = { granted: boolean; running: boolean };
export type AuthResult = { ok: boolean; error?: string };
export type PendingIntent = {
  autoListen?: boolean;
  shareText?: string;
  shareImage?: string;
  quickAction?: string;
};

export const getFloatingOrbState = (): Promise<OverlayState> =>
  onPhone()
    ? invoke<OverlayState>('plugin:ultronpro|overlaystate').catch(() => ({ granted: false, running: false }))
    : Promise.resolve({ granted: false, running: false });

export const setFloatingOrb = (enabled: boolean, color = '#ff2a1f'): Promise<OverlayState> =>
  onPhone()
    ? invoke<OverlayState>('plugin:ultronpro|overlay', { enabled, color }).catch(() => ({ granted: false, running: false }))
    : Promise.resolve({ granted: false, running: false });

export const isBiometricAvailable = (): Promise<boolean> =>
  onPhone()
    ? invoke<{ available?: boolean }>('plugin:ultronpro|biometricavailable').then((r) => !!r.available, () => false)
    : Promise.resolve(false);

export const authenticateBiometric = (title = 'Unlock Ultron Mobile', subtitle = 'Verify with fingerprint, face, or PIN'): Promise<AuthResult> =>
  onPhone()
    ? invoke<AuthResult>('plugin:ultronpro|auth', { title, subtitle }).catch((e) => ({ ok: false, error: String(e) }))
    : Promise.resolve({ ok: true });

export const consumePendingIntent = (): Promise<PendingIntent> =>
  onPhone()
    ? invoke<PendingIntent>('plugin:ultronpro|consumepending').catch(() => ({}))
    : Promise.resolve({});

export const openAssistantSettings = (): Promise<boolean> =>
  onPhone()
    ? invoke<{ opened?: boolean }>('plugin:ultronpro|openassistantsettings').then((r) => !!r.opened, () => false)
    : Promise.resolve(false);

export type SystemMediaState = {
  hasSessionAccess: boolean;
  hasSession: boolean;
  playing: boolean;
  volume: number;
  title?: string;
  artist?: string;
  album?: string;
  sourceApp?: string;
  durationMs?: number;
  positionMs?: number;
  art?: string;
};

export const getSystemMediaState = (): Promise<SystemMediaState> =>
  onPhone()
    ? invoke<SystemMediaState>('plugin:ultronpro|mediastate').catch(() => ({
        hasSessionAccess: false,
        hasSession: false,
        playing: false,
        volume: 60,
      }))
    : Promise.resolve({ hasSessionAccess: false, hasSession: false, playing: false, volume: 60 });

export const controlSystemMedia = (
  op: 'playpause' | 'play' | 'pause' | 'next' | 'previous' | 'volume',
  value?: number,
): Promise<boolean> =>
  onPhone()
    ? invoke<{ ok?: boolean }>('plugin:ultronpro|mediacontrol', { op, value: value ?? -1 }).then((r) => !!r.ok, () => false)
    : Promise.resolve(false);

export const openNotificationAccessSettings = (): Promise<boolean> =>
  onPhone()
    ? invoke<{ opened?: boolean }>('plugin:ultronpro|opennotifsettings').then((r) => !!r.opened, () => false)
    : Promise.resolve(false);

export async function listenProEvents(onReady: () => void): Promise<() => void> {
  if (!onPhone()) return () => undefined;
  try {
    const handle = await addPluginListener('ultronpro', 'ultronEvent', () => onReady());
    return () => void handle.unregister().catch(() => undefined);
  } catch {
    return () => undefined;
  }
}
