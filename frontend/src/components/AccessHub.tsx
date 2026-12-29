import { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  Camera,
  CheckCircle2,
  Download,
  Film,
  Layers,
  MapPin,
  Mic,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import {
  getAccessStatus,
  listenProEvents,
  openAccessSetting,
  requestAllRuntimePermissions,
  type AccessStatus,
  type AccessTarget,
} from '../lib/pro';
import { onPhone } from '../lib/phone';
import { playSfx } from '../lib/sfx';

type RuntimeItem = {
  key: keyof AccessStatus;
  label: string;
  desc: string;
  icon: typeof Mic;
};

type SpecialItem = {
  key: keyof AccessStatus;
  target: AccessTarget;
  label: string;
  desc: string;
  icon: typeof Zap;
};

const RUNTIME_ITEMS: RuntimeItem[] = [
  { key: 'mic', label: 'Microphone', desc: 'Voice commands & hands-free Auto-Pilot', icon: Mic },
  { key: 'camera', label: 'Camera', desc: 'Camera AI Vision & QR scanner', icon: Camera },
  { key: 'location', label: 'GPS Location', desc: 'Lock-Screen Bike Speedometer & Tachometer', icon: MapPin },
  { key: 'media', label: 'Videos & Audio', desc: 'Ultron Cinema local video & song library', icon: Film },
  { key: 'contacts', label: 'Contacts', desc: 'Voice call & message shortcuts', icon: Users },
  { key: 'phone', label: 'Phone Calls', desc: 'Instant voice dialing', icon: Phone },
  { key: 'notifications', label: 'Notifications', desc: 'Background Orb, Auto-Pilot & alerts', icon: Bell },
];

const SPECIAL_ITEMS: SpecialItem[] = [
  { key: 'accessibility', target: 'accessibility', label: 'Auto-Pilot Accessibility', desc: 'Lets Ultron tap, type & drive apps for you', icon: Zap },
  { key: 'overlay', target: 'overlay', label: 'Floating Mini-Orb Overlay', desc: 'Draw Ultron orb on top of other apps', icon: Layers },
  { key: 'fullScreenIntent', target: 'fullscreen', label: 'Lock-Screen Speedometer', desc: 'Show full-screen Bike Speedometer & RPM directly over Lock Screen', icon: ShieldCheck },
  { key: 'battery', target: 'battery', label: 'Unrestricted Battery', desc: 'Stops Samsung/Android from killing Orb, Mic or Bike HUD', icon: BatteryCharging },
  { key: 'installApks', target: 'install', label: 'Install Self-Upgrades', desc: '1-tap permission-gated OTA APK upgrades', icon: Download },
  { key: 'notifListener', target: 'notiflistener', label: 'System Media Sync', desc: 'Read Spotify / YT Music song titles & album art', icon: Bell },
];

const INITIAL: AccessStatus = {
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

export function AccessHub({ sfx = true }: { sfx?: boolean }) {
  const [st, setSt] = useState<AccessStatus>(INITIAL);
  const [busy, setBusy] = useState(false);
  const [tip, setTip] = useState('');

  const refresh = async () => {
    setBusy(true);
    try {
      setSt(await getAccessStatus());
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void refresh();
    let off = () => {};
    void listenProEvents(() => void refresh()).then((u) => {
      off = u;
    });
    const onVis = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      off();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const allKeys = [...RUNTIME_ITEMS.map((i) => i.key), ...SPECIAL_ITEMS.map((i) => i.key)];
  const grantedCount = allKeys.filter((k) => st[k]).length;
  const totalCount = allKeys.length;
  const pct = Math.round((grantedCount / totalCount) * 100);

  const runtimeMissing = RUNTIME_ITEMS.filter((i) => !st[i.key]);
  const nextSpecial = SPECIAL_ITEMS.find((i) => !st[i.key]);

  const onGrantAllRuntime = async () => {
    playSfx('wake', sfx);
    const res = await requestAllRuntimePermissions();
    if (res.allGranted) {
      setTip('All standard permissions are already granted!');
    } else {
      setTip(`Requested ${res.requested} permissions — tap Allow on Android prompts.`);
    }
    setTimeout(() => void refresh(), 1200);
  };

  const onGuidedNext = async () => {
    playSfx('wake', sfx);
    if (runtimeMissing.length > 0) {
      await onGrantAllRuntime();
      return;
    }
    if (nextSpecial) {
      setTip(`Opening Android Settings for: ${nextSpecial.label} — turn it ON and press Back.`);
      await openAccessSetting(nextSpecial.target);
      return;
    }
    setTip(`All ${totalCount} Ultron accesses are enabled!`);
  };

  return (
    <div className="ah">
      <style>{ACCESS_CSS}</style>

      {/* Master Progress Card */}
      <div className="ah-hero">
        <div className="ah-hero-top">
          <span className="ah-ico"><ShieldCheck size={20} /></span>
          <div className="ah-hero-copy">
            <b>Ultron Master Access Hub</b>
            <small>{grantedCount} / {totalCount} permissions active ({pct}%)</small>
          </div>
          <button type="button" className="ah-ref" onClick={() => void refresh()} aria-label="Refresh status">
            <RefreshCw size={15} className={busy ? 'ah-spin' : ''} />
          </button>
        </div>
        <div className="ah-bar"><i style={{ width: `${pct}%` }} /></div>

        {onPhone() && (
          <div className="ah-cta-row">
            <button type="button" className="ah-primary" onClick={() => void onGuidedNext()}>
              <Sparkles size={15} />
              {runtimeMissing.length > 0
                ? `Grant All ${runtimeMissing.length} Permissions Now`
                : nextSpecial
                  ? `Enable Next: ${nextSpecial.label}`
                  : `All ${totalCount} Accesses Active ✓`}
            </button>
            <button type="button" className="ah-sec" onClick={() => void openAccessSetting('appinfo')}>
              App Info
            </button>
          </div>
        )}
        {tip && <p className="ah-tip">{tip}</p>}
      </div>

      {/* Section 1: 1-Tap Batch Runtime Permissions */}
      <div className="ah-sec-hd">
        <span>Core Permissions (1-Tap Batch)</span>
        {onPhone() && runtimeMissing.length > 0 && (
          <button type="button" onClick={() => void onGrantAllRuntime()}>Allow All</button>
        )}
      </div>
      <div className="ah-grid">
        {RUNTIME_ITEMS.map((item) => {
          const ok = st[item.key];
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              className={`ah-card ${ok ? 'ok' : ''}`}
              onClick={() => (ok ? undefined : void onGrantAllRuntime())}
            >
              <div className="ah-ctop">
                <Icon size={16} />
                <span className={`ah-badge ${ok ? 'ok' : ''}`}>{ok ? 'ON' : 'ALLOW'}</span>
              </div>
              <b>{item.label}</b>
              <small>{item.desc}</small>
            </button>
          );
        })}
      </div>

      {/* Section 2: Special Android System Accesses */}
      <div className="ah-sec-hd">
        <span>Android System Switches (1-Tap Deep Links)</span>
      </div>
      <ul className="ah-list">
        {SPECIAL_ITEMS.map((item) => {
          const ok = st[item.key];
          const Icon = item.icon;
          return (
            <li key={item.key} className={ok ? 'ok' : ''}>
              <span className="ah-licon"><Icon size={17} /></span>
              <div className="ah-lcopy">
                <b>{item.label}</b>
                <small>{item.desc}</small>
              </div>
              <button
                type="button"
                className={`ah-lbtn ${ok ? 'ok' : ''}`}
                onClick={() => {
                  playSfx('tap', sfx);
                  setTip(`Opening ${item.label} in Android Settings…`);
                  void openAccessSetting(item.target);
                }}
              >
                {ok ? <><CheckCircle2 size={14} /> Active</> : 'Enable'}
              </button>
            </li>
          );
        })}
        <li>
          <span className="ah-licon"><Sparkles size={17} /></span>
          <div className="ah-lcopy">
            <b>Default Digital Assistant</b>
            <small>Optional: wake Ultron by holding Power/Home button</small>
          </div>
          <button type="button" className="ah-lbtn" onClick={() => void openAccessSetting('assistant')}>
            Open
          </button>
        </li>
      </ul>
    </div>
  );
}

const ACCESS_CSS = `
.ah{display:flex;flex-direction:column;gap:12px;padding-bottom:10px}
.ah-hero{padding:12px;border-radius:16px;border:1px solid color-mix(in srgb,var(--acc) 60%,var(--edge));background:linear-gradient(145deg,color-mix(in srgb,var(--acc) 18%,rgba(0,0,0,.3)),rgba(0,0,0,.22));display:flex;flex-direction:column;gap:10px}
.ah-hero-top{display:flex;align-items:center;gap:10px}
.ah-ico{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--acc) 25%,#000);border:1px solid var(--acc);color:var(--warm)}
.ah-hero-copy{flex:1;min-width:0}
.ah-hero-copy b{display:block;font-size:15px}
.ah-hero-copy small{display:block;font-size:12px;color:var(--muted)}
.ah-ref{flex:none;width:34px;height:34px;border-radius:11px;border:1px solid var(--edge);background:rgba(255,255,255,.06);color:var(--text);display:grid;place-items:center}
.ah-spin{animation:jv-rot 1s linear infinite}
.ah-bar{height:6px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden}
.ah-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--acc),#22c55e);transition:width .3s}
.ah-cta-row{display:flex;gap:8px}
.ah-primary{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:7px;height:42px;padding:0 12px;border:0;border-radius:13px;background:var(--acc);color:#fff;font:600 13px var(--hud-font,"Geist Variable",sans-serif);box-shadow:0 0 18px color-mix(in srgb,var(--acc) 45%,transparent)}
.ah-sec{flex:none;height:42px;padding:0 12px;border-radius:13px;border:1px solid var(--edge);background:rgba(255,255,255,.06);color:var(--text);font-size:12.5px}
.ah-tip{margin:0;font-size:12px;color:#7dd3fc}
.ah-sec-hd{display:flex;align-items:center;justify-content:space-between;font:600 11px "JetBrains Mono Variable",monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.ah-sec-hd button{border:0;background:none;color:var(--warm);font-weight:700;font-size:11.5px}
.ah-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ah-card{display:flex;flex-direction:column;gap:3px;padding:10px;border-radius:14px;border:1px solid var(--edge);background:rgba(255,255,255,.03);color:var(--text);text-align:left}
.ah-card.ok{border-color:rgba(34,197,94,.5);background:rgba(34,197,94,.09)}
.ah-ctop{display:flex;align-items:center;justify-content:space-between;margin-bottom:2px;color:var(--warm)}
.ah-card.ok .ah-ctop{color:#4ade80}
.ah-badge{font:700 9.5px "JetBrains Mono Variable",monospace;padding:2px 6px;border-radius:6px;background:rgba(255,255,255,.08);color:var(--muted)}
.ah-badge.ok{background:rgba(34,197,94,.22);color:#86efac}
.ah-card b{font-size:13px;line-height:1.2}
.ah-card small{font-size:11px;line-height:1.3;color:var(--muted)}
.ah-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px}
.ah-list li{display:flex;align-items:center;gap:10px;padding:10px;border-radius:14px;border:1px solid var(--edge);background:rgba(255,255,255,.03)}
.ah-list li.ok{border-color:rgba(34,197,94,.45);background:rgba(34,197,94,.08)}
.ah-licon{flex:none;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:rgba(255,255,255,.06);color:var(--warm)}
.ah-list li.ok .ah-licon{color:#4ade80}
.ah-lcopy{flex:1;min-width:0}
.ah-lcopy b{display:block;font-size:13.5px}
.ah-lcopy small{display:block;font-size:11.5px;color:var(--muted)}
.ah-lbtn{flex:none;display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 12px;border-radius:10px;border:1px solid color-mix(in srgb,var(--acc) 70%,#fff);background:color-mix(in srgb,var(--acc) 22%,transparent);color:#fff;font:600 12px var(--hud-font,"Geist Variable",sans-serif)}
.ah-lbtn.ok{border-color:rgba(34,197,94,.6);background:rgba(34,197,94,.18);color:#86efac}
`;
