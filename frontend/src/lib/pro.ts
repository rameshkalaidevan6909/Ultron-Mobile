import { addPluginListener, invoke } from '@tauri-apps/api/core';
import { onPhone } from './phone';

export type OverlayState = { granted: boolean; running: boolean };
export type AuthResult = { ok: boolean; error?: string };
export type PendingIntent = {
  autoListen?: boolean;
  shareText?: string;
  shareImage?: string;
  quickAction?: string;
  openMediaUrl?: string;
  openMediaTitle?: string;
  openMediaKind?: 'video' | 'audio';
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

export type DeviceMediaItem = {
  id: string;
  mediaId: number;
  title: string;
  artist?: string;
  folder: string;
  durationMs: number;
  sizeBytes: number;
  width?: number;
  height?: number;
  mime: string;
  mediaType: 'video' | 'audio';
  url: string;
  thumbUrl?: string;
};

export type LocalMediaScan = {
  granted: boolean;
  serverPort?: number;
  videos: DeviceMediaItem[];
  audios: DeviceMediaItem[];
};

export type OnlineVideoResult = {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  views: string;
  thumbnail: string;
  embedUrl: string;
  watchUrl: string;
};

export const requestMediaPermission = (): Promise<boolean> =>
  onPhone()
    ? invoke<{ granted?: boolean }>('plugin:ultronpro|requestmediapermission').then((r) => !!r.granted, () => false)
    : Promise.resolve(false);

export const scanLocalMedia = (): Promise<LocalMediaScan> =>
  onPhone()
    ? invoke<LocalMediaScan>('plugin:ultronpro|scanlocalmedia').catch(() => ({ granted: false, videos: [], audios: [] }))
    : Promise.resolve({ granted: false, videos: [], audios: [] });

export const searchOnlineVideos = (query: string, limit = 12): Promise<OnlineVideoResult[]> =>
  onPhone()
    ? invoke<{ ok?: boolean; items?: OnlineVideoResult[] }>('plugin:ultronpro|searchvideos', { query, limit })
        .then((r) => (Array.isArray(r.items) ? r.items : []), () => [])
    : Promise.resolve([]);

export const setScreenBrightness = (level: number): Promise<boolean> =>
  onPhone()
    ? invoke<{ ok?: boolean }>('plugin:ultronpro|setbrightness', { level }).then((r) => !!r.ok, () => false)
    : Promise.resolve(false);

export const setKeepScreenOn = (enabled: boolean): Promise<boolean> =>
  onPhone()
    ? invoke<{ ok?: boolean }>('plugin:ultronpro|keepscreenon', { enabled }).then((r) => !!r.ok, () => false)
    : Promise.resolve(false);

export const setScreenOrientation = (mode: 'landscape' | 'portrait' | 'auto', fullscreen: boolean): Promise<boolean> =>
  onPhone()
    ? invoke<{ ok?: boolean }>('plugin:ultronpro|setorientation', { mode, fullscreen }).then((r) => !!r.ok, () => false)
    : Promise.resolve(false);

export const enterPictureInPicture = (): Promise<boolean> =>
  onPhone()
    ? invoke<{ ok?: boolean }>('plugin:ultronpro|enterpip').then((r) => !!r.ok, () => false)
    : Promise.resolve(false);

export const openExternalUrl = (url: string): Promise<boolean> =>
  onPhone()
    ? invoke<{ ok?: boolean }>('plugin:ultronpro|openexternalurl', { url }).then((r) => !!r.ok, () => false)
    : Promise.resolve(false);

export type VpnStatus = {
  active: boolean;
  installedPkg: string;
  installedName: string;
};

export const getVpnStatus = (): Promise<VpnStatus> =>
  onPhone()
    ? invoke<VpnStatus>('plugin:ultronpro|vpnstatus').catch(() => ({ active: false, installedPkg: '', installedName: '' }))
    : Promise.resolve({ active: false, installedPkg: '', installedName: '' });

export const openVpnSettings = (): Promise<boolean> =>
  onPhone()
    ? invoke<{ ok?: boolean }>('plugin:ultronpro|openvpnsettings').then((r) => !!r.ok, () => false)
    : Promise.resolve(false);

export const launchVpnApp = (): Promise<{ ok: boolean; action: string; name: string }> =>
  onPhone()
    ? invoke<{ ok?: boolean; action?: string; name?: string }>('plugin:ultronpro|launchvpnapp')
        .then((r) => ({ ok: !!r.ok, action: r.action ?? '', name: r.name ?? '' }), () => ({ ok: false, action: '', name: '' }))
    : Promise.resolve({ ok: false, action: '', name: '' });

export type BikeHudState = {
  running: boolean;
  canFullScreenIntent: boolean;
};

export const launchBikeHud = (bikeName = 'My Bike', accent = '#ff2a1f', lockScreen = true): Promise<boolean> =>
  onPhone()
    ? invoke<{ ok?: boolean }>('plugin:ultronpro|launchbikehud', { bikeName, accent, lockScreen }).then((r) => !!r.ok, () => false)
    : Promise.resolve(false);

export const getBikeHudState = (): Promise<BikeHudState> =>
  onPhone()
    ? invoke<BikeHudState>('plugin:ultronpro|bikehudstate').catch(() => ({ running: false, canFullScreenIntent: true }))
    : Promise.resolve({ running: false, canFullScreenIntent: true });

export const setBikeLockHud = (enabled: boolean, bikeName = 'My Bike', accent = '#ff2a1f'): Promise<BikeHudState> =>
  onPhone()
    ? invoke<BikeHudState>('plugin:ultronpro|setbikelockhud', { enabled, bikeName, accent }).catch(() => ({ running: false, canFullScreenIntent: true }))
    : Promise.resolve({ running: enabled, canFullScreenIntent: true });

export type AccessStatus = {
  mic: boolean;
  camera: boolean;
  location: boolean;
  media: boolean;
  contacts: boolean;
  phone: boolean;
  notifications: boolean;
  overlay: boolean;
  accessibility: boolean;
  battery: boolean;
  notifListener: boolean;
  installApks: boolean;
  fullScreenIntent: boolean;
};

const EMPTY_ACCESS: AccessStatus = {
  mic: false,
  camera: false,
  location: false,
  media: false,
  contacts: false,
  phone: false,
  notifications: false,
  overlay: false,
  accessibility: false,
  battery: false,
  notifListener: false,
  installApks: false,
  fullScreenIntent: false,
};

export const getAccessStatus = (): Promise<AccessStatus> =>
  onPhone()
    ? invoke<AccessStatus>('plugin:ultronpro|accessstatus').catch(() => ({ ...EMPTY_ACCESS }))
    : Promise.resolve({ ...EMPTY_ACCESS });

export const requestAllRuntimePermissions = (): Promise<{ requested: number; allGranted: boolean }> =>
  onPhone()
    ? invoke<{ requested?: number; allGranted?: boolean }>('plugin:ultronpro|requestallruntime')
        .then((r) => ({ requested: r.requested ?? 0, allGranted: !!r.allGranted }), () => ({ requested: 0, allGranted: false }))
    : Promise.resolve({ requested: 0, allGranted: true });

export type AccessTarget =
  | 'accessibility'
  | 'overlay'
  | 'battery'
  | 'notiflistener'
  | 'install'
  | 'fullscreen'
  | 'assistant'
  | 'vpn'
  | 'appinfo';

export const openAccessSetting = (target: AccessTarget): Promise<boolean> =>
  onPhone()
    ? invoke<{ ok?: boolean }>('plugin:ultronpro|openaccess', { target }).then((r) => !!r.ok, () => false)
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
