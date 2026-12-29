import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Droplets, Fuel, Gauge, IndianRupee, Lock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import {
  addFuelEntry,
  computeFuelStats,
  loadFuelState,
  removeFuelEntry,
  updateBikeProfile,
  type BikeFuelState,
} from '../lib/fuelTracker';
import { onPhone } from '../lib/phone';
import { getBikeHudState, launchBikeHud, openAccessSetting, setBikeLockHud } from '../lib/pro';
import { playSfx } from '../lib/sfx';

export function BikeFuelDeck({ sfx = true, accent = '#ff2a1f' }: { sfx?: boolean; accent?: string }) {
  const [state, setState] = useState<BikeFuelState>(() => loadFuelState());
  const [amount, setAmount] = useState('');
  const [litres, setLitres] = useState('');
  const [rate, setRate] = useState(() => String(loadFuelState().defaultPricePerLitre));
  const [odometer, setOdometer] = useState('');
  const [station, setStation] = useState('');
  const [fullTank, setFullTank] = useState(false);
  const [editingBike, setEditingBike] = useState(false);
  const [bikeDraft, setBikeDraft] = useState(state.bikeName);
  const [copied, setCopied] = useState(false);
  const [lockHudOn, setLockHudOn] = useState(false);
  const [canFullScreen, setCanFullScreen] = useState(true);

  useEffect(() => {
    const sync = () => {
      void getBikeHudState().then((st) => {
        setLockHudOn(st.running);
        setCanFullScreen(st.canFullScreenIntent);
      });
    };
    sync();
    const onVis = () => {
      if (!document.hidden) sync();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const stats = computeFuelStats(state.entries);

  const onAmountChange = (val: string) => {
    setAmount(val);
    const a = parseFloat(val);
    const r = parseFloat(rate);
    if (Number.isFinite(a) && a > 0 && Number.isFinite(r) && r > 0) {
      setLitres((a / r).toFixed(2));
    }
  };

  const onLitresChange = (val: string) => {
    setLitres(val);
    const l = parseFloat(val);
    const r = parseFloat(rate);
    if (Number.isFinite(l) && l > 0 && Number.isFinite(r) && r > 0) {
      setAmount(String(Math.round(l * r)));
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const l = parseFloat(litres);
    const a = parseFloat(amount);
    const r = parseFloat(rate);
    const odo = parseFloat(odometer);
    if ((!Number.isFinite(l) || l <= 0) && (!Number.isFinite(a) || a <= 0)) return;
    playSfx('wake', sfx);
    const res = addFuelEntry({
      litres: Number.isFinite(l) && l > 0 ? l : undefined,
      amount: Number.isFinite(a) && a > 0 ? a : undefined,
      pricePerLitre: Number.isFinite(r) && r > 0 ? r : undefined,
      odometer: Number.isFinite(odo) && odo > 0 ? odo : undefined,
      fullTank,
      station,
    });
    setState(res.state);
    setAmount('');
    setLitres('');
    setOdometer('');
    setStation('');
    setFullTank(false);
  };

  const onSaveBike = (e: FormEvent) => {
    e.preventDefault();
    const next = updateBikeProfile({ bikeName: bikeDraft });
    setState(next);
    setEditingBike(false);
  };

  const onDelete = (id: string) => {
    playSfx('tap', sfx);
    setState(removeFuelEntry(id));
  };

  const onToggleLockHud = async () => {
    playSfx('tap', sfx);
    const res = await setBikeLockHud(!lockHudOn, state.bikeName, accent);
    setLockHudOn(res.running);
    setCanFullScreen(res.canFullScreenIntent);
  };

  const onCopyReport = () => {
    const lines = [
      `${state.bikeName} — Petrol & Mileage Report`,
      `This Month: ${stats.monthLitres} L | ₹${stats.monthAmount}`,
      `All Time (${stats.fillCount} fills): ${stats.totalLitres} L | ₹${stats.totalAmount}`,
      stats.avgMileage ? `Avg Mileage: ${stats.avgMileage} km/L (₹${stats.costPerKm}/km)` : '',
      '',
      ...state.entries.slice(0, 20).map((e) => {
        const d = new Date(e.ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        return `${d}: ${e.litres} L · ₹${e.amount} (@ ₹${e.pricePerLitre}/L)${e.odometer ? ` · ${e.odometer} km` : ''}${e.station ? ` · ${e.station}` : ''}`;
      }),
    ].filter(Boolean);
    void navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const maxLitre = Math.max(1, ...state.entries.slice(0, 7).map((e) => e.litres));

  return (
    <div className="bf">
      <style>{FUEL_CSS}</style>

      {/* Bike Header */}
      <div className="bf-head">
        {editingBike ? (
          <form className="bf-bike-edit" onSubmit={onSaveBike}>
            <input value={bikeDraft} onChange={(e) => setBikeDraft(e.target.value)} placeholder="Bike name (e.g. R15, Classic 350)" autoFocus />
            <button type="submit">Save</button>
          </form>
        ) : (
          <div className="bf-bike-title">
            <span className="bf-ico"><Fuel size={18} /></span>
            <div>
              <button type="button" className="bf-name" onClick={() => (setBikeDraft(state.bikeName), setEditingBike(true))}>
                {state.bikeName} <em>Edit</em>
              </button>
              <small>Voice tip: “petrol 500 rupees 4.8 litre” or “petrol evlo aachu”</small>
            </div>
          </div>
        )}
        {state.entries.length > 0 && (
          <button type="button" className="bf-copy" onClick={onCopyReport}>
            {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
          </button>
        )}
      </div>

      {/* Lock-Screen Speedometer + Tachometer Launch Card */}
      <button
        type="button"
        className="bf-hud-launch"
        onClick={() => {
          playSfx('wake', sfx);
          void launchBikeHud(state.bikeName, accent, true).then(() => setLockHudOn(true));
        }}
      >
        <span className="bf-hud-ico"><Gauge size={22} /></span>
        <span className="bf-hud-copy">
          <b>Lock-Screen Speedometer &amp; Tachometer</b>
          <small>Live GPS km/h + RPM + Gear + Trip over Lock Screen · Say “bike mode on pannu”</small>
        </span>
        <span className="bf-hud-go">LAUNCH</span>
      </button>

      {onPhone() && (
        <div className="bf-lock-row">
          <button type="button" className={`bf-lock-btn ${lockHudOn ? 'on' : ''}`} onClick={() => void onToggleLockHud()}>
            <Lock size={14} />
            <span>{lockHudOn ? 'Auto-Show on Lock Screen: ARMED ✓' : 'Auto-Show on Lock Screen: OFF'}</span>
          </button>
          {!canFullScreen && (
            <button type="button" className="bf-lock-perm" onClick={() => void openAccessSetting('fullscreen')}>
              <ShieldCheck size={14} /> Allow Lock-Screen Display
            </button>
          )}
        </div>
      )}

      {/* 4 Telemetry KPI Cards */}
      <div className="bf-kpis">
        <div className="bf-kpi acc">
          <span><Droplets size={13} /> This Month</span>
          <b>{stats.monthLitres} L</b>
          <small>₹{stats.monthAmount.toLocaleString('en-IN')}</small>
        </div>
        <div className="bf-kpi">
          <span><IndianRupee size={13} /> Total Petrol</span>
          <b>{stats.totalLitres} L</b>
          <small>₹{stats.totalAmount.toLocaleString('en-IN')} · {stats.fillCount} fills</small>
        </div>
        <div className="bf-kpi">
          <span><Gauge size={13} /> Mileage</span>
          <b>{stats.avgMileage ? `${stats.avgMileage} km/L` : '—'}</b>
          <small>{stats.costPerKm ? `₹${stats.costPerKm}/km` : 'Add 2 odo readings'}</small>
        </div>
        <div className="bf-kpi">
          <span>Odometer</span>
          <b>{stats.lastOdometer ? `${stats.lastOdometer.toLocaleString('en-IN')} km` : '—'}</b>
          <small>{stats.totalDistanceKm ? `${stats.totalDistanceKm} km tracked` : 'Optional'}</small>
        </div>
      </div>

      {/* Add Petrol Refill Form */}
      <form className="bf-form" onSubmit={onSubmit}>
        <div className="bf-form-hd">
          <b>Add Petrol Refill</b>
          <div className="bf-quick">
            {[200, 300, 500, 1000].map((rs) => (
              <button key={rs} type="button" onClick={() => (playSfx('tap', sfx), onAmountChange(String(rs)))}>
                ₹{rs}
              </button>
            ))}
          </div>
        </div>

        <div className="bf-row3">
          <label>
            <span>Amount (₹)</span>
            <input type="number" inputMode="decimal" step="any" value={amount} onChange={(e) => onAmountChange(e.target.value)} placeholder="500" />
          </label>
          <label>
            <span>Litres (L)</span>
            <input type="number" inputMode="decimal" step="0.01" value={litres} onChange={(e) => onLitresChange(e.target.value)} placeholder="4.90" />
          </label>
          <label>
            <span>Rate (₹/L)</span>
            <input type="number" inputMode="decimal" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="102" />
          </label>
        </div>

        <div className="bf-row2">
          <label>
            <span>Odometer (km, optional)</span>
            <input type="number" inputMode="decimal" step="any" value={odometer} onChange={(e) => setOdometer(e.target.value)} placeholder={stats.lastOdometer ? String(stats.lastOdometer + 150) : '12500'} />
          </label>
          <label>
            <span>Bunk / Note</span>
            <input value={station} onChange={(e) => setStation(e.target.value)} placeholder="IndianOil / HP / Shell" />
          </label>
        </div>

        <div className="bf-actions">
          <label className="bf-check">
            <input type="checkbox" checked={fullTank} onChange={(e) => setFullTank(e.target.checked)} />
            <span>Full Tank</span>
          </label>
          <button type="submit" className="bf-add" disabled={!amount && !litres}>
            <Plus size={16} /> Log Petrol
          </button>
        </div>
      </form>

      {/* Mini Bar Chart of Recent Litres Filled */}
      {state.entries.length > 0 && (
        <div className="bf-chart" aria-label="Recent petrol refills chart">
          <span className="bf-sec">Recent Litres Filled</span>
          <div className="bf-bars">
            {state.entries.slice(0, 7).reverse().map((e) => (
              <div key={e.id} className="bf-bar-col">
                <small>{e.litres}L</small>
                <div className="bf-bar-track">
                  <i style={{ height: `${Math.max(12, Math.round((e.litres / maxLitre) * 100))}%` }} />
                </div>
                <span>{new Date(e.ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Refill History List */}
      {state.entries.length > 0 ? (
        <ul className="bf-list">
          {state.entries.map((e) => (
            <li key={e.id}>
              <div className="bf-entry">
                <div className="bf-e-top">
                  <b>{e.litres} L</b>
                  <span className="bf-amt">₹{e.amount.toLocaleString('en-IN')}</span>
                  {e.fullTank && <span className="bf-tag">FULL</span>}
                </div>
                <small>
                  {new Date(e.ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  {' · '}₹{e.pricePerLitre}/L
                  {e.odometer ? ` · ${e.odometer.toLocaleString('en-IN')} km` : ''}
                  {e.station ? ` · ${e.station}` : ''}
                </small>
              </div>
              <button type="button" className="bf-del" onClick={() => onDelete(e.id)} aria-label="Delete petrol entry">
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="bf-empty">
          No petrol refills logged yet. Tap <b>₹500</b> above or say <b>“petrol 500 rupees 4.9 litre”</b> to start tracking litres, cost &amp; bike mileage!
        </p>
      )}
    </div>
  );
}

const FUEL_CSS = `
.bf{display:flex;flex-direction:column;gap:12px;padding-bottom:10px}
.bf-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.bf-bike-title{display:flex;align-items:center;gap:10px;min-width:0}
.bf-ico{flex:none;width:36px;height:36px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--acc) 22%,transparent);border:1px solid color-mix(in srgb,var(--acc) 60%,var(--edge));color:var(--warm)}
.bf-name{border:0;background:none;padding:0;color:var(--text);font:600 16px/1.2 var(--hud-font,"Geist Variable",sans-serif);display:inline-flex;align-items:center;gap:6px}
.bf-name em{font-style:normal;font-size:11px;color:var(--warm);opacity:.85}
.bf-bike-title small{display:block;font-size:11.5px;color:var(--muted);margin-top:2px}
.bf-bike-edit{flex:1;display:flex;gap:6px}
.bf-bike-edit input{flex:1;height:36px;padding:0 10px;border-radius:10px;border:1px solid var(--edge);background:var(--card,#1d0b0b);color:var(--text)}
.bf-bike-edit button{height:36px;padding:0 12px;border:0;border-radius:10px;background:var(--acc);color:#fff;font-weight:600}
.bf-copy{flex:none;display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 10px;border-radius:11px;border:1px solid var(--edge);background:rgba(255,255,255,.05);color:var(--text);font-size:12px}
.bf-hud-launch{display:flex;align-items:center;gap:10px;padding:12px;border-radius:16px;border:1px solid color-mix(in srgb,var(--acc) 75%,#fff);background:linear-gradient(135deg,color-mix(in srgb,var(--acc) 26%,rgba(0,0,0,.35)),rgba(0,229,255,.1));color:#fff;text-align:left;box-shadow:0 0 22px color-mix(in srgb,var(--acc) 25%,transparent)}
.bf-hud-ico{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:rgba(0,0,0,.45);border:1px solid color-mix(in srgb,var(--acc) 60%,#fff);color:var(--warm)}
.bf-hud-copy{flex:1;min-width:0}
.bf-hud-copy b{display:block;font-size:13.5px;line-height:1.25}
.bf-hud-copy small{display:block;font-size:11px;color:rgba(255,255,255,.76);margin-top:2px;line-height:1.3}
.bf-hud-go{flex:none;padding:5px 10px;border-radius:10px;background:var(--acc);color:#fff;font:700 10.5px "JetBrains Mono Variable",monospace;letter-spacing:.06em}
.bf-lock-row{display:flex;gap:8px;flex-wrap:wrap}
.bf-lock-btn{flex:1;min-width:170px;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 12px;border-radius:12px;border:1px solid var(--edge);background:rgba(255,255,255,.05);color:var(--muted);font:600 12px var(--hud-font,"Geist Variable",sans-serif)}
.bf-lock-btn.on{border-color:rgba(75,224,138,.65);background:rgba(75,224,138,.14);color:#7cf0ac}
.bf-lock-perm{flex:none;display:inline-flex;align-items:center;gap:5px;height:36px;padding:0 12px;border-radius:12px;border:1px solid color-mix(in srgb,var(--acc) 70%,#fff);background:color-mix(in srgb,var(--acc) 22%,transparent);color:#fff;font:600 12px var(--hud-font,"Geist Variable",sans-serif)}
.bf-kpis{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.bf-kpi{padding:11px 12px;border-radius:15px;border:1px solid var(--edge);background:rgba(255,255,255,.04);display:flex;flex-direction:column;gap:2px}
.bf-kpi.acc{border-color:color-mix(in srgb,var(--acc) 70%,#fff);background:color-mix(in srgb,var(--acc) 16%,rgba(0,0,0,.25))}
.bf-kpi span{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}
.bf-kpi b{font:700 19px/1.15 "JetBrains Mono Variable",ui-monospace,monospace;color:var(--text);margin-top:2px}
.bf-kpi small{font-size:11.5px;color:var(--warm)}
.bf-form{display:flex;flex-direction:column;gap:9px;padding:12px;border-radius:16px;border:1px solid var(--edge);background:rgba(255,255,255,.03)}
.bf-form-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.bf-form-hd b{font-size:13.5px}
.bf-quick{display:flex;gap:5px}
.bf-quick button{height:26px;padding:0 9px;border-radius:9px;border:1px solid var(--edge);background:rgba(255,255,255,.06);color:var(--text);font:600 11.5px "JetBrains Mono Variable",monospace}
.bf-row3{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
.bf-row2{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.bf-form label{display:flex;flex-direction:column;gap:3px;min-width:0}
.bf-form label span{font-size:11px;color:var(--muted)}
.bf-form input[type=number],.bf-form input:not([type]){width:100%;height:38px;padding:0 10px;border-radius:11px;border:1px solid var(--edge);background:var(--card,#1d0b0b);color:var(--text);font-size:14px;box-sizing:border-box}
.bf-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px}
.bf-check{flex-direction:row!important;align-items:center;gap:6px!important;font-size:12.5px;color:var(--text)}
.bf-add{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 18px;border:0;border-radius:13px;background:var(--acc);color:#fff;font:600 13.5px var(--hud-font,"Geist Variable",sans-serif);box-shadow:0 0 18px color-mix(in srgb,var(--acc) 45%,transparent)}
.bf-chart{padding:11px 12px;border-radius:15px;border:1px solid var(--edge);background:rgba(255,255,255,.03);display:flex;flex-direction:column;gap:8px}
.bf-sec{font:600 11px "JetBrains Mono Variable",monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.bf-bars{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;align-items:end;height:96px}
.bf-bar-col{display:flex;flex-direction:column;align-items:center;gap:4px;height:100%}
.bf-bar-col small{font:600 10px "JetBrains Mono Variable",monospace;color:var(--warm)}
.bf-bar-track{flex:1;width:100%;max-width:22px;border-radius:8px;background:rgba(255,255,255,.06);display:flex;align-items:flex-end;overflow:hidden}
.bf-bar-track i{width:100%;border-radius:8px;background:linear-gradient(180deg,var(--warm),var(--acc))}
.bf-bar-col span{font-size:9.5px;color:var(--muted);white-space:nowrap}
.bf-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.bf-list li{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:14px;border:1px solid var(--edge);background:rgba(255,255,255,.03)}
.bf-entry{flex:1;min-width:0}
.bf-e-top{display:flex;align-items:center;gap:8px}
.bf-e-top b{font:700 15px "JetBrains Mono Variable",monospace;color:var(--text)}
.bf-amt{font:600 13px "JetBrains Mono Variable",monospace;color:var(--warm)}
.bf-tag{padding:1px 6px;border-radius:6px;background:color-mix(in srgb,var(--acc) 30%,transparent);border:1px solid var(--acc);font:700 9.5px "JetBrains Mono Variable",monospace;color:#fff}
.bf-entry small{display:block;margin-top:2px;font-size:11.5px;color:var(--muted)}
.bf-del{flex:none;width:32px;height:32px;border:0;border-radius:50%;background:rgba(255,255,255,.05);color:var(--muted);display:grid;place-items:center}
.bf-empty{margin:4px 0;text-align:center;font-size:13px;line-height:1.5;color:var(--muted)}
`;
