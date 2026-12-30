import { useEffect, useState, type FormEvent } from 'react';
import { Bot, CheckCircle2, Crosshair, ExternalLink, GitBranch, GraduationCap, OctagonX, Play, RefreshCw, Rocket, ShieldAlert, Sparkles, Trash2, Zap } from 'lucide-react';
import { AUTO_PILOT_PRESETS } from '../lib/autopilot';
import { allowPilot, haltPilot, pilotState, whenPilotReady } from '../lib/pilot';
import { playSfx } from '../lib/sfx';
import { lessons, unlearn, type Lesson } from '../lib/teach';
import { buildUpgradeIssueUrl, gatherUpstreamFeatures, type UpstreamFeatureItem } from '../lib/update';

export type MissionLog = {
  id: string;
  task: string;
  status: 'running' | 'done';
  result?: string;
};

/**
 * Futuristic Autonomous Auto-Pilot Mission Command Center (inside bottom sheet's Pilot tab).
 */
export function AutoPilotDeck({
  autoPilot,
  onToggleAutoPilot,
  runningMission,
  history,
  onLaunchMission,
  onTeachMacro,
  upgradeAvailable = false,
  onCheckUpgrade,
  onAiGatherFeatures,
  hasAiKey = true,
  aiNames = [],
  onOpenAiKeys,
  onOpenAccess,
  sfx = true,
}: {
  autoPilot: boolean;
  onToggleAutoPilot: (next: boolean) => void;
  runningMission: string | null;
  history: MissionLog[];
  onLaunchMission: (task: string) => void;
  onTeachMacro: () => void;
  upgradeAvailable?: boolean;
  onCheckUpgrade?: () => void;
  onAiGatherFeatures?: (focus?: string) => void;
  hasAiKey?: boolean;
  aiNames?: string[];
  onOpenAiKeys?: () => void;
  onOpenAccess?: () => void;
  sfx?: boolean;
}) {
  const [state, setState] = useState<'checking' | 'old' | 'off' | 'ready'>('checking');
  const [missionDraft, setMissionDraft] = useState('');
  const [macros, setMacros] = useState<Lesson[]>([]);
  const [upstream, setUpstream] = useState<UpstreamFeatureItem[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState('');
  const [upgradeIdea, setUpgradeIdea] = useState('');

  const loadMacros = () => void lessons().then(setMacros).catch(() => setMacros([]));

  useEffect(() => {
    let alive = true;
    void pilotState().then((s) => alive && setState(s));
    loadMacros();
    const stopWait = whenPilotReady(() => alive && setState('ready'));
    return () => {
      alive = false;
      stopWait();
    };
  }, []);

  const submitMission = (e: FormEvent) => {
    e.preventDefault();
    const t = missionDraft.trim();
    if (!t) return;
    playSfx('wake', sfx);
    setMissionDraft('');
    onLaunchMission(t);
  };

  const scanUpstream = async () => {
    playSfx('tap', sfx);
    setScanning(true);
    setScanNote('');
    try {
      const items = await gatherUpstreamFeatures();
      setUpstream(items);
      setScanNote(`Gathered ${items.length} latest upstream OpenUltron updates.`);
    } catch {
      setScanNote('Could not reach GitHub right now. Check internet and retry.');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="ap">
      <style>{AUTOPILOT_CSS}</style>

      {/* Live Engine Status & Auto-Pilot Toggle Card */}
      <div className={`ap-hero ${state === 'ready' && hasAiKey ? 'ready' : ''}`}>
        <div className="ap-hero-top">
          <div className="ap-orb-icon" aria-hidden>
            <Bot size={22} />
          </div>
          <div className="ap-hero-copy">
            <span className="ap-sys-tag">
              {state === 'ready' && hasAiKey
                ? `AUTOPILOT // ONLINE (${aiNames[0] || 'AI'})`
                : state === 'ready'
                  ? 'AUTOPILOT // QUICK MODE (ADD FREE AI KEY)'
                  : state === 'old'
                    ? 'AUTOPILOT // ANDROID 11+ REQUIRED'
                    : 'AUTOPILOT // SETUP NEEDED'}
            </span>
            <b>Ultron Autonomous Pilot</b>
          </div>
          <label className="ap-sw-wrap" aria-label="Toggle Auto-Pilot mode">
            <input
              type="checkbox"
              role="switch"
              checked={autoPilot}
              onChange={(e) => {
                playSfx('tap', sfx);
                onToggleAutoPilot(e.target.checked);
              }}
            />
          </label>
        </div>

        <p className="ap-desc">
          {autoPilot
            ? 'Auto-Pilot is ACTIVE: say any task in Tamil, Tanglish, or English (e.g. “YouTube la Leo trailer podu”, “Amma ku WhatsApp la hi anuppu”, “Swiggy la biryani order pannu”).'
            : 'Switch Auto-Pilot ON to automatically open apps and complete tasks hands-free from voice or text.'}
        </p>

        {state === 'off' && (
          <div className="ap-perm">
            <ShieldAlert size={16} aria-hidden />
            <span>Step 1: Enable <b>Ultron Pilot</b> in Android Accessibility so Auto-Pilot can tap &amp; drive apps for you.</span>
            <button type="button" onClick={() => (playSfx('tap', sfx), void allowPilot())}>
              Enable Accessibility
            </button>
          </div>
        )}

        {!hasAiKey && onOpenAiKeys && (
          <div className="ap-perm">
            <Sparkles size={16} aria-hidden />
            <span>Step 2: Add a <b>free Google Gemini / NVIDIA AI key</b> so Auto-Pilot can read screens &amp; tap buttons inside any app (quick open/search already works offline!).</span>
            <button type="button" onClick={() => (playSfx('tap', sfx), onOpenAiKeys())}>
              Add Free AI Key
            </button>
          </div>
        )}

        {onOpenAccess && (
          <div className="ap-perm">
            <CheckCircle2 size={16} aria-hidden />
            <span>Grant all 13 phone permissions (Contacts, Calls, Mic, Accessibility, Overlay, Lock HUD) in one place.</span>
            <button type="button" onClick={() => (playSfx('tap', sfx), onOpenAccess())}>
              All Permissions
            </button>
          </div>
        )}
      </div>

      {/* Emergency STOP Banner when a mission is actively executing */}
      {runningMission && (
        <div className="ap-live" role="status">
          <div className="ap-live-info">
            <span className="ap-pulse" aria-hidden />
            <div>
              <small>EXECUTING AUTONOMOUS MISSION</small>
              <b>{runningMission}</b>
            </div>
          </div>
          <button
            type="button"
            className="ap-stop"
            onClick={() => (playSfx('tap', sfx), void haltPilot())}
          >
            <OctagonX size={16} aria-hidden /> STOP
          </button>
        </div>
      )}

      {/* Custom Mission Launcher */}
      <form className="ap-form" onSubmit={submitMission}>
        <input
          value={missionDraft}
          onChange={(e) => setMissionDraft(e.target.value)}
          placeholder="Command a mission (e.g. Open YouTube and play…)"
          autoComplete="off"
        />
        <button type="submit" disabled={!missionDraft.trim()} aria-label="Launch Auto-Pilot mission">
          <Rocket size={17} aria-hidden /> Run
        </button>
      </form>

      {/* Self-Evolve & Auto-Upgrade Studio */}
      <div className="ap-evolve">
        <div className="ap-sec-head">
          <h4><GitBranch size={14} aria-hidden /> Self-Upgrade &amp; Feature Gatherer</h4>
          {upgradeAvailable && <span className="ap-new-pill">NEW OTA</span>}
        </div>
        <p className="ap-desc">
          Auto-checks <b>Ultron-Mobile</b> releases for 1-tap OTA APK upgrades, gathers latest upstream <b>OpenUltron</b> commits, and lets AI draft new code upgrades.
        </p>
        <div className="ap-evo-acts">
          {onCheckUpgrade && (
            <button type="button" className={upgradeAvailable ? 'primary' : ''} onClick={() => (playSfx('wake', sfx), onCheckUpgrade())}>
              <RefreshCw size={14} aria-hidden /> {upgradeAvailable ? 'Install OTA Upgrade' : 'Check OTA Update'}
            </button>
          )}
          <button type="button" onClick={() => void scanUpstream()} disabled={scanning}>
            <GitBranch size={14} aria-hidden /> {scanning ? 'Scanning…' : 'Gather Upstream'}
          </button>
          {onAiGatherFeatures && (
            <button type="button" onClick={() => (playSfx('wake', sfx), onAiGatherFeatures(upgradeIdea.trim() || undefined))}>
              <Sparkles size={14} aria-hidden /> AI Gather Features
            </button>
          )}
        </div>
        {scanNote && <p className="ap-hint">{scanNote}</p>}
        {upstream.length > 0 && (
          <ul className="ap-log">
            {upstream.slice(0, 5).map((u) => (
              <li key={u.sha}>
                <GitBranch size={13} aria-hidden />
                <div>
                  <b>{u.message}</b>
                  <small>{u.sha} · {u.date}</small>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="ap-form">
          <input
            value={upgradeIdea}
            onChange={(e) => setUpgradeIdea(e.target.value)}
            placeholder="Describe a code upgrade to draft or queue…"
            autoComplete="off"
          />
          <button
            type="button"
            disabled={!upgradeIdea.trim()}
            onClick={() => {
              playSfx('tap', sfx);
              const url = buildUpgradeIssueUrl(
                upgradeIdea.trim(),
                `Requested from Ultron Mobile Self-Upgrade Studio:\n\n${upgradeIdea.trim()}\n\nPlease implement, test, and let GitHub Actions auto-publish the OTA APK.`,
              );
              window.open(url, '_blank', 'noopener');
            }}
            aria-label="Queue upgrade on GitHub"
          >
            <ExternalLink size={15} aria-hidden /> Queue
          </button>
        </div>
      </div>

      {/* 1-Tap Futuristic Mission Presets */}
      <div className="ap-sec">
        <h4><Zap size={14} aria-hidden /> 1-Tap Auto-Pilot Missions</h4>
        <div className="ap-grid">
          {AUTO_PILOT_PRESETS.map((m) => (
            <button
              key={m.id}
              type="button"
              className="ap-card"
              onClick={() => (playSfx('wake', sfx), onLaunchMission(m.prompt))}
            >
              <span className="ap-tag">{m.tag}</span>
              <b>{m.title}</b>
              <small>{m.prompt}</small>
            </button>
          ))}
        </div>
      </div>

      {/* Zero-AI Taught Macros */}
      <div className="ap-sec">
        <div className="ap-sec-head">
          <h4><GraduationCap size={14} aria-hidden /> Zero-AI Taught Macros</h4>
          <button type="button" className="ap-mini-act" onClick={() => (playSfx('tap', sfx), onTeachMacro())}>
            + Teach New
          </button>
        </div>
        {macros.length ? (
          <ul className="ap-macros">
            {macros.map((l) => (
              <li key={l.name}>
                <div className="ap-mcopy">
                  <b>{l.name}</b>
                  <small>{l.steps.length} recorded steps · Offline replay</small>
                </div>
                <button type="button" className="ap-mrun" onClick={() => (playSfx('wake', sfx), onLaunchMission(l.name))} aria-label={`Run ${l.name}`}>
                  <Play size={14} fill="currentColor" />
                </button>
                <button
                  type="button"
                  className="ap-mdel"
                  onClick={() => void unlearn(l.name).then(loadMacros)}
                  aria-label={`Delete ${l.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ap-hint">
            Tap <b>+ Teach New</b> to show Ultron a routine once — Auto-Pilot replays it offline without using any AI key.
          </p>
        )}
      </div>

      {/* Mission Execution Log */}
      {history.length > 0 && (
        <div className="ap-sec">
          <h4><Crosshair size={14} aria-hidden /> Recent Missions</h4>
          <ul className="ap-log">
            {history.slice(0, 6).map((h) => (
              <li key={h.id}>
                <CheckCircle2 size={14} className={h.status === 'done' ? 'done' : ''} aria-hidden />
                <div>
                  <b>{h.task}</b>
                  {h.result && <small>{h.result}</small>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="ap-safety">
        Safety Guard: Auto-Pilot asks before sending, buying, or deleting, never types passwords, and stays out of banking apps. Say <b>STOP</b> anytime.
      </p>
    </div>
  );
}

const AUTOPILOT_CSS = `
.ap{display:flex;flex-direction:column;gap:14px;padding-bottom:10px}
.ap-hero{padding:14px;border:1px solid color-mix(in srgb,var(--acc) 45%,var(--edge));border-radius:20px;background:linear-gradient(145deg,color-mix(in srgb,var(--acc) 14%,rgba(255,255,255,.04)),rgba(0,0,0,.35));display:flex;flex-direction:column;gap:10px}
.ap-hero.ready{border-color:color-mix(in srgb,#4be08a 45%,var(--acc))}
.ap-hero-top{display:flex;align-items:center;gap:11px}
.ap-orb-icon{flex:none;width:42px;height:42px;border-radius:14px;display:grid;place-items:center;background:color-mix(in srgb,var(--acc) 22%,rgba(0,0,0,.4));border:1px solid color-mix(in srgb,var(--acc) 70%,#fff);color:var(--warm);box-shadow:0 0 18px color-mix(in srgb,var(--acc) 35%,transparent)}
.ap-hero-copy{flex:1;min-width:0}
.ap-sys-tag{display:block;font:600 10px/1.2 "JetBrains Mono Variable",ui-monospace,monospace;letter-spacing:.12em;color:#4be08a}
.ap-hero:not(.ready) .ap-sys-tag{color:var(--warm)}
.ap-hero-copy b{display:block;margin-top:2px;font:600 16px var(--hud-font,"Geist Variable",sans-serif);color:var(--text)}
.ap-desc{margin:0;font-size:13px;line-height:1.45;color:var(--muted)}
.ap-perm{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:14px;background:rgba(255,154,90,.12);border:1px solid rgba(255,154,90,.35);font-size:12.5px;line-height:1.45;color:var(--text)}
.ap-perm button{align-self:flex-start;height:36px;padding:0 14px;border:0;border-radius:18px;background:var(--acc);color:#fff;font:600 13px var(--hud-font,"Geist Variable",sans-serif)}
.ap-live{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border:1px solid #ff4d4f;border-radius:18px;background:rgba(255,42,31,.16)}
.ap-live-info{display:flex;align-items:center;gap:10px;min-width:0}
.ap-live-info small{display:block;font:600 9.5px "JetBrains Mono Variable",ui-monospace,monospace;letter-spacing:.1em;color:#ff9a5a}
.ap-live-info b{display:block;font-size:13.5px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ap-pulse{flex:none;width:10px;height:10px;border-radius:50%;background:#ff4d4f;box-shadow:0 0 12px #ff4d4f;animation:ph-bar .8s ease-in-out infinite alternate}
.ap-stop{flex:none;display:inline-flex;align-items:center;gap:5px;height:36px;padding:0 14px;border:0;border-radius:18px;background:#ff2a1f;color:#fff;font:700 12.5px var(--hud-font,"Geist Variable",sans-serif)}
.ap-form{display:flex;gap:8px}
.ap-form input{flex:1;min-width:0;height:46px;padding:0 14px;border:1px solid var(--edge);border-radius:16px;background:var(--card,#1d0b0b);color:var(--text);font:400 14.5px var(--hud-font,"Geist Variable",sans-serif)}
.ap-form button{flex:none;display:inline-flex;align-items:center;gap:6px;height:46px;padding:0 16px;border:0;border-radius:16px;background:var(--acc);color:#fff;font:600 14px var(--hud-font,"Geist Variable",sans-serif)}
.ap-form button:disabled{opacity:.4}
.ap-sec{display:flex;flex-direction:column;gap:8px}
.ap-sec-head{display:flex;align-items:center;justify-content:space-between}
.ap-sec h4{margin:0;display:inline-flex;align-items:center;gap:6px;font:600 12.5px "JetBrains Mono Variable",ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.ap-mini-act{height:30px;padding:0 12px;border:1px solid color-mix(in srgb,var(--acc) 60%,var(--edge));border-radius:15px;background:color-mix(in srgb,var(--acc) 16%,transparent);color:var(--text);font:500 12px var(--hud-font,"Geist Variable",sans-serif)}
.ap-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ap-card{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:11px;border:1px solid var(--edge);border-radius:16px;background:rgba(255,255,255,.04);color:var(--text);text-align:left}
.ap-tag{font:600 9.5px "JetBrains Mono Variable",ui-monospace,monospace;letter-spacing:.1em;color:var(--warm)}
.ap-card b{font:600 13.5px/1.2 var(--hud-font,"Geist Variable",sans-serif)}
.ap-card small{font-size:11.5px;line-height:1.35;color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ap-macros,.ap-log{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.ap-macros li{display:flex;align-items:center;gap:8px;padding:10px 12px;border:1px solid var(--edge);border-radius:14px;background:rgba(255,255,255,.04)}
.ap-mcopy{flex:1;min-width:0}
.ap-mcopy b{display:block;font-size:14px;color:var(--text)}
.ap-mcopy small{display:block;font-size:12px;color:var(--muted)}
.ap-mrun{width:34px;height:34px;border:0;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center}
.ap-mdel{width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.06);color:var(--muted);display:grid;place-items:center}
.ap-log li{display:flex;align-items:flex-start;gap:8px;padding:9px 11px;border:1px solid var(--edge);border-radius:12px;background:rgba(255,255,255,.03);font-size:12.5px}
.ap-log li svg{flex:none;margin-top:2px;color:var(--muted)}.ap-log li svg.done{color:#4be08a}
.ap-log b{display:block;color:var(--text);font-weight:500}.ap-log small{display:block;color:var(--muted);margin-top:2px}
.ap-hint,.ap-safety{margin:0;font-size:12.5px;line-height:1.45;color:var(--muted)}
.ap-safety{padding-top:4px;border-top:1px solid var(--edge);font-size:11.5px;opacity:.85}
.ap-evolve{padding:13px;border:1px solid color-mix(in srgb,var(--acc) 38%,var(--edge));border-radius:18px;background:rgba(255,255,255,.03);display:flex;flex-direction:column;gap:10px}
.ap-new-pill{padding:3px 8px;border-radius:999px;background:#4be08a;color:#050a07;font:700 10px "JetBrains Mono Variable",ui-monospace,monospace;letter-spacing:.08em}
.ap-evo-acts{display:flex;flex-wrap:wrap;gap:6px}
.ap-evo-acts button{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border:1px solid var(--edge);border-radius:16px;background:rgba(255,255,255,.06);color:var(--text);font:500 12.5px var(--hud-font,"Geist Variable",sans-serif)}
.ap-evo-acts button.primary{border-color:#4be08a;background:rgba(75,224,138,.2);color:#fff}
`;
