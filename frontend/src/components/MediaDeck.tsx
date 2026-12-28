import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Disc3,
  FolderPlus,
  Link2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Smartphone,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  AMBIENT_CHANNELS,
  EQ_PRESETS,
  EQ_PRESET_KEYS,
  formatTime,
  ultronMedia,
  type MediaSnapshot,
} from '../lib/mediaPlayer';
import { onPhone } from '../lib/phone';
import {
  controlSystemMedia,
  getSystemMediaState,
  openNotificationAccessSettings,
  type SystemMediaState,
} from '../lib/pro';
import { playSfx } from '../lib/sfx';

type DeckTab = 'local' | 'synth' | 'system';

/** Hook that subscribes to the singleton Ultron media engine. */
export function useUltronMedia(): MediaSnapshot {
  const [snap, setSnap] = useState<MediaSnapshot>(() => ultronMedia.snapshot());
  useEffect(() => ultronMedia.subscribe(setSnap), []);
  return snap;
}

/** Real-time radial FFT audio spectrum canvas surrounding the Holographic Holo-Disc. */
function HoloSpectrumCanvas({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let lastT = 0;

    const draw = (t: number) => {
      if (document.hidden) return;
      if (active) raf = requestAnimationFrame(draw);
      if (active && t - lastT < 28) return;
      lastT = t;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = canvas.clientWidth || 210;
      if (canvas.width !== Math.round(size * dpr)) {
        canvas.width = canvas.height = Math.round(size * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const style = getComputedStyle(canvas);
      const acc = style.getPropertyValue('--acc').trim() || '#ff2a1f';
      const warm = style.getPropertyValue('--warm').trim() || '#ff9a5a';

      const c = size / 2;
      const innerR = size * 0.36;
      const maxLen = size * 0.12;
      const bars = 40;
      const spectrum = ultronMedia.sampleSpectrum(bars);

      // Subtle holographic scan ring
      ctx.strokeStyle = acc;
      ctx.globalAlpha = active ? 0.35 : 0.16;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.arc(c, c, innerR - 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Radial neon frequency bars
      ctx.lineCap = 'round';
      for (let i = 0; i < bars; i++) {
        const ang = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const val = active ? spectrum[i] : 0.08;
        const len = Math.max(3, val * maxLen);
        ctx.strokeStyle = val > 0.62 ? warm : acc;
        ctx.globalAlpha = active ? 0.35 + val * 0.65 : 0.25;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(ang) * innerR, c + Math.sin(ang) * innerR);
        ctx.lineTo(c + Math.cos(ang) * (innerR + len), c + Math.sin(ang) * (innerR + len));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    draw(performance.now());
    const onVis = () => {
      if (!document.hidden && active) {
        lastT = 0;
        raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      cancelAnimationFrame(raf);
    };
  }, [active]);

  return <canvas ref={ref} className="hm-spec" aria-hidden="true" />;
}

/**
 * Full Futuristic Holographic Media Player Deck (inside the bottom sheet's Media tab).
 */
export function HoloMediaDeck({ sfx = true }: { sfx?: boolean }) {
  const snap = useUltronMedia();
  const [tab, setTab] = useState<DeckTab>(() =>
    snap.mode === 'ambient' ? 'synth' : snap.mode === 'track' ? 'local' : onPhone() ? 'synth' : 'local',
  );
  const [sys, setSys] = useState<SystemMediaState>({
    hasSessionAccess: false,
    hasSession: false,
    playing: false,
    volume: 65,
  });
  const [streamInput, setStreamInput] = useState('');
  const [showUrlBox, setShowUrlBox] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pollSys = () => void getSystemMediaState().then(setSys);

  useEffect(() => {
    if (!onPhone()) return;
    pollSys();
    const id = setInterval(() => {
      if (!document.hidden && tab === 'system') pollSys();
    }, 2500);
    return () => clearInterval(id);
  }, [tab]);

  const activeTrack = snap.mode === 'track' && snap.index >= 0 ? snap.tracks[snap.index] : null;
  const activeAmbient = snap.mode === 'ambient'
    ? AMBIENT_CHANNELS.find((c) => c.id === snap.ambientId) ?? null
    : null;

  const isSysView = tab === 'system';
  const deckPlaying = isSysView ? sys.playing : snap.playing;
  const deckTitle = isSysView
    ? sys.title || (sys.playing ? 'Playing on Android' : 'System Media Ready')
    : activeTrack
      ? activeTrack.title
      : activeAmbient
        ? activeAmbient.title
        : 'Ultron Holo Deck';
  const deckSubtitle = isSysView
    ? [sys.artist, sys.sourceApp].filter(Boolean).join(' · ') || 'Control Spotify, YouTube Music & phone audio'
    : activeTrack
      ? activeTrack.artist
      : activeAmbient
        ? `${activeAmbient.subtitle} · ${activeAmbient.bpm}`
        : 'Add phone tracks or launch Cyber Synth';
  const deckBadge = isSysView
    ? sys.sourceApp
      ? `SYS·LINK // ${sys.sourceApp.toUpperCase()}`
      : 'SYS·MEDIA // ANDROID AUDIO'
    : snap.mode === 'ambient'
      ? `OFFLINE SYNTH // ${EQ_PRESETS[snap.eq].label.toUpperCase()}`
      : `HOLO AUDIO // ${EQ_PRESETS[snap.eq].label.toUpperCase()} · ${snap.rate}x`;

  const onPlayPause = () => {
    playSfx('tap', sfx);
    if (isSysView) {
      void controlSystemMedia('playpause').then(() => setTimeout(pollSys, 350));
    } else {
      ultronMedia.togglePlayPause();
    }
  };
  const onNext = () => {
    playSfx('tap', sfx);
    if (isSysView) void controlSystemMedia('next').then(() => setTimeout(pollSys, 400));
    else ultronMedia.next();
  };
  const onPrev = () => {
    playSfx('tap', sfx);
    if (isSysView) void controlSystemMedia('previous').then(() => setTimeout(pollSys, 400));
    else ultronMedia.prev();
  };

  const onAddUrl = (e: FormEvent) => {
    e.preventDefault();
    if (ultronMedia.addStreamUrl(streamInput)) {
      setStreamInput('');
      setShowUrlBox(false);
      setTab('local');
    }
  };

  const RATES = [0.75, 1, 1.25, 1.5];
  const nextRate = () => {
    playSfx('tap', sfx);
    const i = RATES.indexOf(snap.rate);
    ultronMedia.setRate(RATES[(i + 1) % RATES.length]);
  };

  return (
    <div className="hm">
      <style>{MEDIA_CSS}</style>

      {/* Mode Switcher */}
      <div className="hm-modes" role="tablist" aria-label="Media source">
        <button type="button" role="tab" aria-selected={tab === 'local'} onClick={() => setTab('local')}>
          <Disc3 size={15} aria-hidden /> Phone Music
        </button>
        <button type="button" role="tab" aria-selected={tab === 'synth'} onClick={() => setTab('synth')}>
          <Radio size={15} aria-hidden /> Cyber Synth
        </button>
        <button type="button" role="tab" aria-selected={tab === 'system'} onClick={() => setTab('system')}>
          <Smartphone size={15} aria-hidden /> System Sync
        </button>
      </div>

      {/* Centerpiece Holographic Holo-Disc + Live Radial FFT Spectrum */}
      <div className="hm-stage">
        <div className={`hm-disc-wrap ${deckPlaying ? 'spin' : ''}`}>
          <HoloSpectrumCanvas active={deckPlaying} />
          <div className="hm-disc">
            {isSysView && sys.art ? (
              <img src={`data:image/jpeg;base64,${sys.art}`} alt="Album art" className="hm-art" />
            ) : (
              <div className="hm-core">
                <div className="hm-ring hm-r1" />
                <div className="hm-ring hm-r2" />
                <div className="hm-spindle" />
              </div>
            )}
          </div>
        </div>
        <span className="hm-badge">{deckBadge}</span>
        <h3 className="hm-title">{deckTitle}</h3>
        <p className="hm-sub">{deckSubtitle}</p>
        {snap.error && !isSysView && <p className="hm-err">{snap.error}</p>}
      </div>

      {/* Plasma Seek Bar (for local files / audio streams) */}
      {!isSysView && snap.mode === 'track' && (
        <div className="hm-seek">
          <span>{formatTime(snap.currentTime)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(1, snap.duration)}
            step={0.5}
            value={Math.min(snap.currentTime, snap.duration || 0)}
            onChange={(e) => ultronMedia.seek(Number(e.target.value))}
            aria-label="Seek audio position"
          />
          <span>{formatTime(snap.duration)}</span>
        </div>
      )}

      {/* Futuristic Transport Controls */}
      <div className="hm-controls">
        {!isSysView ? (
          <button
            type="button"
            className={`hm-ctl ${snap.shuffle ? 'on' : ''}`}
            onClick={() => (playSfx('tap', sfx), ultronMedia.toggleShuffle())}
            aria-label="Toggle shuffle"
          >
            <Shuffle size={18} />
          </button>
        ) : (
          <span className="hm-ctl-spacer" />
        )}

        <button type="button" className="hm-ctl" onClick={onPrev} aria-label="Previous track">
          <SkipBack size={22} />
        </button>

        <button
          type="button"
          className={`hm-play ${deckPlaying ? 'on' : ''}`}
          onClick={onPlayPause}
          aria-label={deckPlaying ? 'Pause' : 'Play'}
        >
          {deckPlaying ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
        </button>

        <button type="button" className="hm-ctl" onClick={onNext} aria-label="Next track">
          <SkipForward size={22} />
        </button>

        {!isSysView ? (
          <button
            type="button"
            className={`hm-ctl ${snap.repeat !== 'off' ? 'on' : ''}`}
            onClick={() => (playSfx('tap', sfx), ultronMedia.cycleRepeat())}
            aria-label={`Repeat mode: ${snap.repeat}`}
          >
            {snap.repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
          </button>
        ) : (
          <span className="hm-ctl-spacer" />
        )}
      </div>

      {/* Volume & Speed Telemetry Row */}
      <div className="hm-vol">
        <Volume2 size={17} aria-hidden />
        <input
          type="range"
          min={0}
          max={100}
          value={isSysView ? sys.volume : Math.round(snap.volume * 100)}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (isSysView) {
              setSys((s) => ({ ...s, volume: v }));
              void controlSystemMedia('volume', v);
            } else {
              ultronMedia.setVolume(v / 100);
            }
          }}
          aria-label="Media volume"
        />
        <output>{isSysView ? `${sys.volume}%` : `${Math.round(snap.volume * 100)}%`}</output>
        {!isSysView && (
          <button type="button" className="hm-rate" onClick={nextRate} aria-label="Playback speed">
            {snap.rate}×
          </button>
        )}
      </div>

      {/* 3-Band Holographic Equalizer Preset Strip */}
      {!isSysView && (
        <div className="hm-eq" role="group" aria-label="Equalizer presets">
          <span className="hm-eq-lbl"><Sliders size={13} aria-hidden /> EQ</span>
          {EQ_PRESET_KEYS.map((id) => (
            <button
              key={id}
              type="button"
              className={snap.eq === id ? 'on' : ''}
              onClick={() => (playSfx('tap', sfx), ultronMedia.setEq(id))}
            >
              {EQ_PRESETS[id].label}
            </button>
          ))}
        </div>
      )}

      {/* Source Content: Phone Music Queue */}
      {tab === 'local' && (
        <div className="hm-panel">
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) ultronMedia.addLocalFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="hm-add-row">
            <button type="button" className="hm-add-btn" onClick={() => fileRef.current?.click()}>
              <FolderPlus size={17} aria-hidden /> Add Songs from Phone
            </button>
            <button type="button" className="hm-url-btn" onClick={() => setShowUrlBox((v) => !v)} aria-label="Add stream URL">
              <Link2 size={17} aria-hidden /> Stream URL
            </button>
          </div>

          {showUrlBox && (
            <form className="hm-url-form" onSubmit={onAddUrl}>
              <input
                value={streamInput}
                onChange={(e) => setStreamInput(e.target.value)}
                placeholder="Paste .mp3 or live radio stream URL…"
                autoComplete="off"
              />
              <button type="submit" disabled={!streamInput.trim()}>Play</button>
            </form>
          )}

          {snap.tracks.length ? (
            <ul className="hm-list">
              {snap.tracks.map((tr, i) => {
                const current = snap.mode === 'track' && snap.index === i;
                return (
                  <li key={tr.id} className={current ? 'on' : ''}>
                    <button type="button" className="hm-track-pick" onClick={() => ultronMedia.playTrack(i)}>
                      <span className="hm-idx">{current && snap.playing ? '▶' : String(i + 1).padStart(2, '0')}</span>
                      <span className="hm-tmeta">
                        <b>{tr.title}</b>
                        <small>{tr.artist}</small>
                      </span>
                    </button>
                    <button type="button" className="hm-del" onClick={() => ultronMedia.removeTrack(tr.id)} aria-label="Remove track">
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="hm-empty">
              Pick MP3, M4A, WAV or FLAC files from your phone to unlock live FFT spectrum &amp; 3-band EQ, or switch to <b>Cyber Synth</b> for instant offline futuristic audio.
            </p>
          )}
        </div>
      )}

      {/* Source Content: 4 Offline Procedural Cyber Synth Channels */}
      {tab === 'synth' && (
        <div className="hm-grid">
          {AMBIENT_CHANNELS.map((ch) => {
            const active = snap.mode === 'ambient' && snap.ambientId === ch.id && snap.playing;
            return (
              <button
                key={ch.id}
                type="button"
                className={`hm-ch ${active ? 'on' : ''}`}
                onClick={() => {
                  playSfx('wake', sfx);
                  if (active) ultronMedia.togglePlayPause();
                  else ultronMedia.playAmbient(ch.id);
                }}
              >
                <div className="hm-ch-top">
                  <span className="hm-ch-bpm">{ch.bpm}</span>
                  {active && <span className="hm-eqbars" aria-hidden><i /><i /><i /></span>}
                </div>
                <b>{ch.title}</b>
                <small>{ch.subtitle}</small>
              </button>
            );
          })}
        </div>
      )}

      {/* Source Content: Android System Media Controller (Spotify, YT Music, etc.) */}
      {tab === 'system' && (
        <div className="hm-panel">
          <div className="hm-sys-card">
            <b>{sys.hasSessionAccess ? 'Live Session Sync Enabled' : 'Universal Android Media Remote'}</b>
            <p>
              {sys.hasSessionAccess
                ? 'Ultron reads live track titles, artists, and album art from Spotify, YouTube Music, YouTube, and local players.'
                : 'Play/Pause, Next, Previous, and Volume work right now. Enable Notification Access once to display live Spotify / YouTube Music song titles & album covers here.'}
            </p>
            {!sys.hasSessionAccess && onPhone() && (
              <button type="button" className="hm-add-btn" onClick={() => void openNotificationAccessSettings()}>
                Enable Live Track &amp; Album Art Sync
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Floating Futuristic Mini-Player Bar on the main HUD screen when audio is playing.
 */
export function HoloMiniPlayer({
  onOpen,
  sfx = true,
}: {
  onOpen: () => void;
  sfx?: boolean;
}) {
  const snap = useUltronMedia();
  if (snap.mode === 'idle') return null;

  const track = snap.mode === 'track' && snap.index >= 0 ? snap.tracks[snap.index] : null;
  const amb = snap.mode === 'ambient' ? AMBIENT_CHANNELS.find((c) => c.id === snap.ambientId) : null;
  const title = track?.title ?? amb?.title ?? 'Ultron Audio';
  const sub = track ? `${formatTime(snap.currentTime)} / ${formatTime(snap.duration)}` : amb?.bpm ?? 'HOLO AUDIO';

  return (
    <div className="hm-mini" role="region" aria-label="Now playing">
      <style>{MINI_CSS}</style>
      <button type="button" className="hm-mini-main" onClick={() => (playSfx('tap', sfx), onOpen())}>
        <span className={`hm-mini-disc ${snap.playing ? 'spin' : ''}`} aria-hidden><Disc3 size={20} /></span>
        <span className="hm-mini-copy">
          <b>{title}</b>
          <small>{sub}</small>
        </span>
        {snap.playing && <span className="hm-eqbars" aria-hidden><i /><i /><i /></span>}
      </button>
      <button type="button" className="hm-mini-btn" onClick={() => (playSfx('tap', sfx), ultronMedia.prev())} aria-label="Previous">
        <SkipBack size={16} />
      </button>
      <button type="button" className="hm-mini-btn accent" onClick={() => (playSfx('tap', sfx), ultronMedia.togglePlayPause())} aria-label={snap.playing ? 'Pause' : 'Play'}>
        {snap.playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>
      <button type="button" className="hm-mini-btn" onClick={() => (playSfx('tap', sfx), ultronMedia.next())} aria-label="Next">
        <SkipForward size={16} />
      </button>
      <button type="button" className="hm-mini-btn" onClick={() => (playSfx('tap', sfx), ultronMedia.stop())} aria-label="Stop audio">
        <X size={15} />
      </button>
    </div>
  );
}

const MINI_CSS = `
.hm-mini{display:flex;align-items:center;gap:4px;margin:0 14px 10px;padding:6px 8px 6px 10px;border:1px solid color-mix(in srgb,var(--acc) 55%,var(--edge));border-radius:24px;background:color-mix(in srgb,var(--glass) 94%,rgba(0,0,0,.4));backdrop-filter:blur(18px);box-shadow:0 8px 26px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.14);animation:ph-up .28s var(--spring)}
.hm-mini-main{flex:1;min-width:0;display:flex;align-items:center;gap:10px;border:0;background:none;color:var(--text);padding:0;text-align:left}
.hm-mini-disc{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;border:1.5px solid var(--acc);background:radial-gradient(circle,color-mix(in srgb,var(--acc) 35%,#000),#050508);color:var(--warm);box-shadow:0 0 14px color-mix(in srgb,var(--acc) 45%,transparent)}
.hm-mini-disc.spin{animation:jv-rot 4.2s linear infinite}
.hm-mini-copy{flex:1;min-width:0}
.hm-mini-copy b{display:block;font:500 13.5px/1.2 var(--hud-font,"Geist Variable",sans-serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hm-mini-copy small{display:block;margin-top:2px;font:500 10.5px "JetBrains Mono Variable",ui-monospace,monospace;color:var(--muted)}
.hm-mini-btn{flex:none;width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.07);color:var(--text);display:grid;place-items:center}
.hm-mini-btn.accent{background:var(--acc);color:#fff;box-shadow:0 0 14px color-mix(in srgb,var(--acc) 55%,transparent)}
.hm-eqbars{display:inline-flex;align-items:flex-end;gap:2.5px;height:14px;padding-right:4px}
.hm-eqbars i{width:2.5px;height:100%;border-radius:2px;background:var(--warm);transform-origin:bottom;animation:ph-bar .55s ease-in-out infinite alternate}
.hm-eqbars i:nth-child(2){animation-delay:-.3s}.hm-eqbars i:nth-child(3){animation-delay:-.15s}
`;

const MEDIA_CSS = `
.hm{display:flex;flex-direction:column;gap:14px;padding-bottom:8px}
.hm-modes{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:4px;border-radius:18px;background:rgba(255,255,255,.05);border:1px solid var(--edge)}
.hm-modes button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:38px;border:0;border-radius:14px;background:none;color:var(--muted);font:500 12.5px var(--hud-font,"Geist Variable",sans-serif);transition:background .2s,color .2s}
.hm-modes button[aria-selected=true]{background:color-mix(in srgb,var(--acc) 26%,var(--card,#1d0b0b));color:#fff;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--acc) 70%,#fff)}
.hm-stage{display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:6px 4px 2px}
.hm-disc-wrap{position:relative;width:196px;height:196px;display:grid;place-items:center;margin-bottom:4px}
.hm-spec{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.hm-disc{width:124px;height:124px;border-radius:50%;padding:4px;background:conic-gradient(from 0deg,var(--acc),rgba(255,255,255,.15),var(--warm),rgba(255,255,255,.1),var(--acc));box-shadow:0 0 32px color-mix(in srgb,var(--acc) 45%,transparent),inset 0 0 18px rgba(0,0,0,.8);display:grid;place-items:center;overflow:hidden}
.hm-disc-wrap.spin .hm-disc{animation:jv-rot 7s linear infinite}
.hm-art{width:100%;height:100%;border-radius:50%;object-fit:cover}
.hm-core{position:relative;width:100%;height:100%;border-radius:50%;background:radial-gradient(circle at 38% 35%,#221318,#060408 68%);display:grid;place-items:center}
.hm-ring{position:absolute;border-radius:50%;border:1px solid color-mix(in srgb,var(--acc) 55%,transparent)}
.hm-r1{inset:14px;border-style:dashed;opacity:.7}.hm-r2{inset:28px;border-color:color-mix(in srgb,var(--warm) 65%,transparent);opacity:.85}
.hm-spindle{width:22px;height:22px;border-radius:50%;background:radial-gradient(circle,#fff,var(--warm) 45%,var(--acc));box-shadow:0 0 16px var(--acc)}
.hm-badge{font:600 10px/1 "JetBrains Mono Variable",ui-monospace,monospace;letter-spacing:.14em;color:color-mix(in srgb,var(--warm) 72%,var(--text));opacity:.9}
.hm-title{margin:2px 0 0;font:600 19px/1.2 var(--hud-font,"Geist Variable",sans-serif);color:var(--text);max-width:26ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-sub{margin:0;font-size:13px;color:var(--muted);max-width:34ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-err{margin:4px 0 0;font-size:12.5px;color:#ff8a80}
.hm-seek{display:flex;align-items:center;gap:10px;font:500 11.5px "JetBrains Mono Variable",ui-monospace,monospace;color:var(--muted)}
.hm-seek input{flex:1;accent-color:var(--acc);height:4px}
.hm-controls{display:flex;align-items:center;justify-content:center;gap:16px}
.hm-ctl{width:46px;height:46px;border:1px solid var(--edge);border-radius:50%;background:rgba(255,255,255,.05);color:var(--text);display:grid;place-items:center;transition:border-color .2s,color .2s}
.hm-ctl.on{border-color:var(--acc);color:var(--warm);background:color-mix(in srgb,var(--acc) 18%,transparent)}
.hm-ctl-spacer{width:46px;height:46px}
.hm-play{width:64px;height:64px;border:0;border-radius:50%;color:#fff;background:linear-gradient(145deg,color-mix(in srgb,var(--acc) 85%,var(--warm)),color-mix(in srgb,var(--acc) 70%,#000));box-shadow:0 0 28px color-mix(in srgb,var(--acc) 55%,transparent),inset 0 1px 1px rgba(255,255,255,.45);display:grid;place-items:center}
.hm-vol{display:flex;align-items:center;gap:10px;padding:8px 12px;border:1px solid var(--edge);border-radius:16px;background:rgba(255,255,255,.04);color:var(--muted)}
.hm-vol input{flex:1;accent-color:var(--acc)}
.hm-vol output{min-width:36px;text-align:right;font:500 12px "JetBrains Mono Variable",ui-monospace,monospace;color:var(--text)}
.hm-rate{border:1px solid var(--edge);border-radius:10px;padding:4px 9px;background:rgba(255,255,255,.08);color:var(--text);font:600 11.5px "JetBrains Mono Variable",ui-monospace,monospace}
.hm-eq{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none}
.hm-eq-lbl{display:inline-flex;align-items:center;gap:4px;font:600 11px "JetBrains Mono Variable",ui-monospace,monospace;color:var(--muted);padding-right:2px}
.hm-eq button{flex:none;height:30px;padding:0 11px;border:1px solid var(--edge);border-radius:15px;background:rgba(255,255,255,.04);color:var(--muted);font:500 12px var(--hud-font,"Geist Variable",sans-serif)}
.hm-eq button.on{border-color:color-mix(in srgb,var(--acc) 80%,#fff);background:color-mix(in srgb,var(--acc) 24%,transparent);color:#fff}
.hm-panel{display:flex;flex-direction:column;gap:10px}
.hm-add-row{display:flex;gap:8px}
.hm-add-btn{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 14px;border:1px solid color-mix(in srgb,var(--acc) 65%,#fff);border-radius:16px;background:color-mix(in srgb,var(--acc) 22%,var(--card,#1d0b0b));color:#fff;font:500 13.5px var(--hud-font,"Geist Variable",sans-serif)}
.hm-url-btn{flex:none;display:inline-flex;align-items:center;gap:6px;height:44px;padding:0 14px;border:1px solid var(--edge);border-radius:16px;background:rgba(255,255,255,.05);color:var(--text);font:500 13px var(--hud-font,"Geist Variable",sans-serif)}
.hm-url-form{display:flex;gap:8px}
.hm-url-form input{flex:1;min-width:0;height:42px;padding:0 12px;border:1px solid var(--edge);border-radius:14px;background:var(--card,#1d0b0b);color:var(--text);font-size:14px}
.hm-url-form button{flex:none;height:42px;padding:0 16px;border:0;border-radius:14px;background:var(--acc);color:#fff;font-weight:600}
.hm-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.hm-list li{display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--edge);border-radius:14px;background:rgba(255,255,255,.03)}
.hm-list li.on{border-color:color-mix(in srgb,var(--acc) 75%,#fff);background:color-mix(in srgb,var(--acc) 16%,transparent)}
.hm-track-pick{flex:1;min-width:0;display:flex;align-items:center;gap:10px;border:0;background:none;color:var(--text);text-align:left;padding:4px}
.hm-idx{flex:none;width:22px;text-align:center;font:600 12px "JetBrains Mono Variable",ui-monospace,monospace;color:var(--warm)}
.hm-tmeta{flex:1;min-width:0}
.hm-tmeta b{display:block;font:500 14px/1.25 var(--hud-font,"Geist Variable",sans-serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hm-tmeta small{display:block;font-size:12px;color:var(--muted)}
.hm-del{flex:none;width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.05);color:var(--muted);display:grid;place-items:center}
.hm-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.hm-ch{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:12px;border:1px solid var(--edge);border-radius:18px;background:linear-gradient(145deg,rgba(255,255,255,.05),rgba(0,0,0,.22));color:var(--text);text-align:left}
.hm-ch.on{border-color:color-mix(in srgb,var(--acc) 85%,#fff);background:linear-gradient(145deg,color-mix(in srgb,var(--acc) 26%,transparent),rgba(0,0,0,.35));box-shadow:0 0 22px color-mix(in srgb,var(--acc) 25%,transparent)}
.hm-ch-top{width:100%;display:flex;align-items:center;justify-content:space-between;min-height:16px}
.hm-ch-bpm{font:600 10px "JetBrains Mono Variable",ui-monospace,monospace;letter-spacing:.1em;color:var(--warm)}
.hm-ch b{font:600 14px/1.2 var(--hud-font,"Geist Variable",sans-serif)}
.hm-ch small{font-size:12px;line-height:1.3;color:var(--muted)}
.hm-sys-card{padding:14px;border:1px solid var(--edge);border-radius:18px;background:rgba(255,255,255,.04);display:flex;flex-direction:column;gap:10px}
.hm-sys-card b{font-size:15px;color:var(--text)}
.hm-sys-card p{margin:0;font-size:13.5px;line-height:1.5;color:var(--muted)}
.hm-empty{margin:4px 0;text-align:center;font-size:13.5px;line-height:1.5;color:var(--muted)}
.hm-eqbars{display:inline-flex;align-items:flex-end;gap:2.5px;height:13px}
.hm-eqbars i{width:2.5px;height:100%;border-radius:2px;background:var(--warm);transform-origin:bottom;animation:ph-bar .55s ease-in-out infinite alternate}
.hm-eqbars i:nth-child(2){animation-delay:-.3s}.hm-eqbars i:nth-child(3){animation-delay:-.15s}
`;
