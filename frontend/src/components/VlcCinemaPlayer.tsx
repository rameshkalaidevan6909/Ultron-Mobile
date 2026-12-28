import { useEffect, useRef, useState, type TouchEvent } from 'react';
import {
  Camera,
  ChevronDown,
  ExternalLink,
  ListVideo,
  Lock,
  Maximize2,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Shield,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sliders,
  Smartphone,
  Subtitles,
  Sun,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import {
  ASPECT_MODES,
  EQ_BAND_LABELS,
  EQ_PRESETS,
  EQ_PRESET_KEYS,
  PLAYBACK_RATES,
  formatTime,
  getActiveSubtitleText,
  ultronMedia,
  type MediaSnapshot,
} from '../lib/mediaPlayer';
import {
  enterPictureInPicture,
  getVpnStatus,
  launchVpnApp,
  openExternalUrl,
  openVpnSettings,
  setKeepScreenOn,
  setScreenBrightness,
  setScreenOrientation,
  type VpnStatus,
} from '../lib/pro';
import { onPhone } from '../lib/phone';
import { playSfx } from '../lib/sfx';

type SubPanel = null | 'eq' | 'sub' | 'sleep' | 'queue' | 'vpn';

type GestureHud = {
  kind: 'brightness' | 'volume' | 'seek' | 'skip';
  label: string;
  pct?: number;
};

/**
 * Fullscreen VLC-Grade Cinema Video Player overlay for Ultron Mobile v1.5.0.
 * Features:
 * - Left-side vertical swipe = native Android screen brightness
 * - Right-side vertical swipe = volume up to 200% VLC software audio boost
 * - Horizontal swipe = precision scrub seek; double-tap left/right = -10s / +10s
 * - Lock screen, Aspect ratio switcher, Playback speed (0.25x–3x), 10-band Graphic EQ,
 *   SRT/VTT subtitles + timing sync, A-B loop, Sleep timer, Video snapshot, Landscape rotate,
 *   Native Picture-in-Picture, Up-Next / Search Results drawer, and Live Auto-VPN Shield.
 */
export function VlcCinemaPlayer({ snap, sfx = true }: { snap: MediaSnapshot; sfx?: boolean }) {
  const activeTrack = snap.mode === 'track' && snap.index >= 0 ? snap.tracks[snap.index] : null;
  const isVideo = activeTrack?.mediaType === 'video';
  const isYouTube = activeTrack?.mediaType === 'youtube';
  const visible = snap.cinemaOpen && (isVideo || isYouTube);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; x: number }>({ time: 0, x: 0 });
  const touchRef = useRef<{
    startX: number;
    startY: number;
    mode: null | 'brightness' | 'volume' | 'seek';
    baseVal: number;
    moved: boolean;
  }>({ startX: 0, startY: 0, mode: null, baseVal: 0, moved: false });

  const [controlsVisible, setControlsVisible] = useState(true);
  const [locked, setLocked] = useState(false);
  const [landscape, setLandscape] = useState(false);
  const [brightness, setBrightness] = useState(0.75);
  const [panel, setPanel] = useState<SubPanel>(null);
  const [subSize, setSubSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [hud, setHud] = useState<GestureHud | null>(null);
  const [toast, setToast] = useState('');
  const [vpn, setVpn] = useState<VpnStatus>({ active: false, installedPkg: '', installedName: '' });

  // Attach <video> element to UltronMediaEngine whenever visible & native video
  useEffect(() => {
    if (visible && isVideo && videoRef.current) {
      ultronMedia.attachVideoElement(videoRef.current);
    }
    return () => {
      if (!visible) ultronMedia.attachVideoElement(null);
    };
  }, [visible, isVideo, activeTrack?.id]);

  // Keep Android screen awake & restore brightness/orientation when closing cinema mode
  useEffect(() => {
    if (!visible) {
      void setKeepScreenOn(false);
      void setScreenOrientation('auto', false);
      void setScreenBrightness(-1);
      setLandscape(false);
      setLocked(false);
      setPanel(null);
      return;
    }
    void setKeepScreenOn(true);
    if (onPhone()) void getVpnStatus().then(setVpn);
    return () => {
      void setKeepScreenOn(false);
      void setScreenOrientation('auto', false);
      void setScreenBrightness(-1);
    };
  }, [visible]);

  // Auto-hide VLC HUD controls after 3.8s while playing native video
  const bumpControls = () => {
    setControlsVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (isVideo && snap.playing && !panel) {
      hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3800);
    }
  };

  useEffect(() => {
    if (!visible) return;
    bumpControls();
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [visible, snap.playing, panel, isVideo]);

  const showHud = (next: GestureHud) => {
    setHud(next);
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudTimerRef.current = setTimeout(() => setHud(null), 950);
  };

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2200);
  };

  if (!visible || !activeTrack) return null;

  const activeSubText = isVideo ? getActiveSubtitleText(snap.subtitles, snap.currentTime, snap.subtitleOffset) : '';
  const aspectLabel = ASPECT_MODES.find((a) => a.id === snap.aspect)?.label ?? 'Best Fit';

  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (locked || e.touches.length !== 1 || !isVideo) return;
    const t = e.touches[0];
    touchRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      mode: null,
      baseVal: 0,
      moved: false,
    };
  };

  const onTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (locked || e.touches.length !== 1 || !isVideo) return;
    const t = e.touches[0];
    const st = touchRef.current;
    const dx = t.clientX - st.startX;
    const dy = t.clientY - st.startY;
    const rect = e.currentTarget.getBoundingClientRect();

    if (!st.mode) {
      if (Math.hypot(dx, dy) < 18) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        st.mode = 'seek';
        st.baseVal = snap.currentTime;
      } else if (st.startX < rect.left + rect.width * 0.48) {
        st.mode = 'brightness';
        st.baseVal = brightness;
      } else {
        st.mode = 'volume';
        st.baseVal = snap.volume;
      }
      st.moved = true;
    }

    if (st.mode === 'brightness') {
      const next = Math.max(0.05, Math.min(1, st.baseVal - dy / Math.max(220, rect.height * 0.65)));
      setBrightness(next);
      void setScreenBrightness(next);
      showHud({ kind: 'brightness', label: `${Math.round(next * 100)}%`, pct: Math.round(next * 100) });
    } else if (st.mode === 'volume') {
      const next = Math.max(0, Math.min(2.0, st.baseVal - (dy / Math.max(220, rect.height * 0.65)) * 1.6));
      ultronMedia.setVolume(next);
      showHud({ kind: 'volume', label: `${Math.round(next * 100)}%`, pct: Math.round(next * 100) });
    } else if (st.mode === 'seek') {
      const delta = Math.round((dx / Math.max(240, rect.width)) * 90);
      const target = Math.max(0, Math.min(snap.duration || 0, st.baseVal + delta));
      ultronMedia.seek(target);
      showHud({
        kind: 'seek',
        label: `${delta >= 0 ? '+' : ''}${delta}s · ${formatTime(target)}`,
      });
    }
  };

  const onTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (!isVideo) return;
    if (locked) {
      setControlsVisible((v) => !v);
      return;
    }
    if (touchRef.current.moved) {
      touchRef.current.mode = null;
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    const prev = lastTapRef.current;
    if (now - prev.time < 290 && Math.abs(touch.clientX - prev.x) < 70) {
      lastTapRef.current = { time: 0, x: 0 };
      const isLeft = touch.clientX < rect.left + rect.width * 0.45;
      const isRight = touch.clientX > rect.left + rect.width * 0.55;
      if (isLeft) {
        ultronMedia.seekBy(-10);
        showHud({ kind: 'skip', label: '⏪ -10s' });
      } else if (isRight) {
        ultronMedia.seekBy(10);
        showHud({ kind: 'skip', label: '+10s ⏩' });
      } else {
        ultronMedia.togglePlayPause();
      }
      return;
    }
    lastTapRef.current = { time: now, x: touch.clientX };
    if (controlsVisible && !panel) setControlsVisible(false);
    else bumpControls();
  };

  const toggleLandscape = () => {
    playSfx('tap', sfx);
    const next = !landscape;
    setLandscape(next);
    void setScreenOrientation(next ? 'landscape' : 'portrait', next);
  };

  const handlePiP = async () => {
    playSfx('tap', sfx);
    setPanel(null);
    setControlsVisible(false);
    const ok = await enterPictureInPicture();
    if (!ok) flashToast('PiP requires Android 8+ Picture-in-Picture permission');
  };

  const handleSnapshot = () => {
    playSfx('tap', sfx);
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) {
      flashToast('Snapshot available for local/direct videos');
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `ultron-frame-${Math.floor(v.currentTime)}s.png`;
      a.click();
      flashToast('Snapshot captured!');
    } catch {
      flashToast('Could not capture frame for this stream');
    }
  };

  const cycleRate = () => {
    playSfx('tap', sfx);
    const idx = PLAYBACK_RATES.indexOf(snap.rate as (typeof PLAYBACK_RATES)[number]);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    ultronMedia.setRate(next);
    flashToast(`Speed ${next}×`);
  };

  const onLoadSubFile = (file?: File) => {
    if (!file) return;
    void file.text().then((txt) => {
      ultronMedia.loadSubtitles(txt, file.name);
      flashToast(`Loaded subtitles: ${file.name}`);
    });
  };

  const sleepLabel = snap.sleepEndOfTrack
    ? 'End'
    : snap.sleepEndsAt
      ? `${Math.max(1, Math.ceil((snap.sleepEndsAt - Date.now()) / 60000))}m`
      : '';

  const loopLabel =
    snap.loopA !== null && snap.loopB !== null
      ? `A↔B`
      : snap.loopA !== null
        ? 'Set B'
        : 'A-B';

  return (
    <div className={`vlc ${landscape ? 'land' : ''}`} role="dialog" aria-label="Ultron Cinema Player">
      <style>{VLC_CSS}</style>

      {/* Hidden subtitle picker */}
      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.vtt,text/plain"
        hidden
        onChange={(e) => {
          onLoadSubFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Video Surface */}
      <div
        className="vlc-stage"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onClick={() => {
          if (!onPhone() && isVideo && !locked) {
            if (controlsVisible && !panel) setControlsVisible(false);
            else bumpControls();
          }
        }}
      >
        {isVideo && (
          <video
            ref={videoRef}
            className={`vlc-video aspect-${snap.aspect.replace(':', '-')}`}
            playsInline
            autoPlay
            crossOrigin="anonymous"
          />
        )}

        {isYouTube && (
          <iframe
            key={activeTrack.videoId || activeTrack.url}
            src={activeTrack.url}
            title={activeTrack.title}
            className="vlc-iframe"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        )}

        {/* Live SRT/VTT Subtitles Overlay */}
        {activeSubText && (
          <div className={`vlc-subs sz-${subSize}`} aria-live="polite">
            {activeSubText}
          </div>
        )}

        {/* Swipe Gesture HUD (Brightness / Volume 200% / Seek / Skip) */}
        {hud && (
          <div className="vlc-hud" aria-live="polite">
            {hud.kind === 'brightness' && <Sun size={22} />}
            {hud.kind === 'volume' && <Volume2 size={22} />}
            <span>{hud.label}</span>
            {hud.pct !== undefined && (
              <div className="vlc-hud-bar">
                <i style={{ width: `${Math.min(100, hud.pct / (hud.kind === 'volume' ? 2 : 1))}%` }} />
              </div>
            )}
          </div>
        )}

        {toast && <div className="vlc-toast">{toast}</div>}
      </div>

      {/* Screen Lock Unlock Button */}
      {locked && controlsVisible && (
        <button
          type="button"
          className="vlc-unlock"
          onClick={() => (playSfx('tap', sfx), setLocked(false), bumpControls())}
        >
          <Unlock size={18} /> Unlock Screen
        </button>
      )}

      {/* Top Cinema Bar (always visible for YouTube or when controlsVisible for native video) */}
      {!locked && (controlsVisible || isYouTube) && (
        <header className="vlc-top">
          <button
            type="button"
            className="vlc-ico"
            onClick={() => (playSfx('tap', sfx), ultronMedia.setCinemaOpen(false))}
            aria-label="Minimize to Mini-Player"
            title="Minimize"
          >
            <ChevronDown size={22} />
          </button>

          <div className="vlc-meta">
            <b>{activeTrack.title}</b>
            <small>
              {activeTrack.artist}
              {activeTrack.resolution ? ` · ${activeTrack.resolution}` : ''}
              {isYouTube ? ' · ONLINE' : ''}
            </small>
          </div>

          <button
            type="button"
            className={`vlc-pill ${vpn.active ? 'ok' : snap.autoVpnShield ? 'shield' : ''}`}
            onClick={() => {
              playSfx('tap', sfx);
              if (onPhone()) void getVpnStatus().then(setVpn);
              setPanel((p) => (p === 'vpn' ? null : 'vpn'));
            }}
            title="Auto-VPN Shield"
          >
            {vpn.active ? <ShieldCheck size={14} /> : <Shield size={14} />}
            <span>{vpn.active ? 'VPN ON' : snap.autoVpnShield ? 'SHIELD' : 'VPN'}</span>
          </button>

          {isYouTube && activeTrack.watchUrl && (
            <button
              type="button"
              className="vlc-ico"
              onClick={() => (playSfx('tap', sfx), void openExternalUrl(activeTrack.watchUrl!))}
              aria-label="Open in YouTube"
              title="Open in YouTube"
            >
              <ExternalLink size={18} />
            </button>
          )}

          {onPhone() && (
            <button type="button" className="vlc-ico" onClick={() => void handlePiP()} aria-label="Picture in Picture" title="PiP">
              <PictureInPicture2 size={18} />
            </button>
          )}

          <button type="button" className="vlc-ico" onClick={toggleLandscape} aria-label="Rotate screen" title="Rotate">
            <Smartphone size={18} />
          </button>

          <button
            type="button"
            className="vlc-ico"
            onClick={() => (playSfx('tap', sfx), ultronMedia.stop())}
            aria-label="Close player"
          >
            <X size={20} />
          </button>
        </header>
      )}

      {/* Center Transport Overlay (for native videos) */}
      {!locked && isVideo && controlsVisible && (
        <div className="vlc-center">
          <button type="button" className="vlc-cbtn" onClick={() => (playSfx('tap', sfx), ultronMedia.seekBy(-10), showHud({ kind: 'skip', label: '⏪ -10s' }))} aria-label="Rewind 10 seconds">
            <RotateCcw size={22} />
            <span>10</span>
          </button>
          <button type="button" className="vlc-cbtn" onClick={() => (playSfx('tap', sfx), ultronMedia.prev())} aria-label="Previous video">
            <SkipBack size={22} />
          </button>
          <button type="button" className="vlc-play" onClick={() => (playSfx('tap', sfx), ultronMedia.togglePlayPause())} aria-label={snap.playing ? 'Pause' : 'Play'}>
            {snap.playing ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" />}
          </button>
          <button type="button" className="vlc-cbtn" onClick={() => (playSfx('tap', sfx), ultronMedia.next())} aria-label="Next video">
            <SkipForward size={22} />
          </button>
          <button type="button" className="vlc-cbtn" onClick={() => (playSfx('tap', sfx), ultronMedia.seekBy(10), showHud({ kind: 'skip', label: '+10s ⏩' }))} aria-label="Forward 10 seconds">
            <RotateCw size={22} />
            <span>10</span>
          </button>
        </div>
      )}

      {/* Bottom VLC Controls */}
      {!locked && (controlsVisible || isYouTube) && (
        <footer className="vlc-bot">
          {isVideo && (
            <div className="vlc-seek">
              <span>{formatTime(snap.currentTime)}</span>
              <input
                type="range"
                min={0}
                max={Math.max(1, snap.duration)}
                step={0.25}
                value={Math.min(snap.currentTime, snap.duration || 0)}
                onChange={(e) => ultronMedia.seek(Number(e.target.value))}
                aria-label="Seek video"
              />
              <span>-{formatTime(Math.max(0, snap.duration - snap.currentTime))}</span>
            </div>
          )}

          <div className="vlc-bar">
            {isVideo && (
              <>
                <button type="button" className="vlc-chip" onClick={() => (playSfx('tap', sfx), setLocked(true), setPanel(null))}>
                  <Lock size={14} /> Lock
                </button>
                <button type="button" className="vlc-chip" onClick={() => (playSfx('tap', sfx), ultronMedia.cycleAspect(), flashToast(ASPECT_MODES[(ASPECT_MODES.findIndex((a) => a.id === snap.aspect) + 1) % ASPECT_MODES.length].label))}>
                  <Maximize2 size={14} /> {aspectLabel}
                </button>
                <button type="button" className="vlc-chip" onClick={cycleRate}>
                  {snap.rate}×
                </button>
                <button type="button" className={`vlc-chip ${panel === 'eq' ? 'on' : ''}`} onClick={() => setPanel((p) => (p === 'eq' ? null : 'eq'))}>
                  <Sliders size={14} /> EQ {Math.round(snap.volume * 100)}%
                </button>
                <button type="button" className={`vlc-chip ${snap.subtitles.length || panel === 'sub' ? 'on' : ''}`} onClick={() => setPanel((p) => (p === 'sub' ? null : 'sub'))}>
                  <Subtitles size={14} /> Sub
                </button>
                <button type="button" className={`vlc-chip ${snap.loopA !== null ? 'on' : ''}`} onClick={() => (playSfx('tap', sfx), ultronMedia.toggleAbLoop())}>
                  <Repeat size={14} /> {loopLabel}
                </button>
                <button type="button" className={`vlc-chip ${sleepLabel || panel === 'sleep' ? 'on' : ''}`} onClick={() => setPanel((p) => (p === 'sleep' ? null : 'sleep'))}>
                  <Moon size={14} /> {sleepLabel || 'Sleep'}
                </button>
                <button type="button" className="vlc-chip" onClick={handleSnapshot}>
                  <Camera size={14} /> Snap
                </button>
              </>
            )}

            {isYouTube && (
              <>
                <button type="button" className="vlc-chip" onClick={() => (playSfx('tap', sfx), ultronMedia.prev())}>
                  <SkipBack size={14} /> Prev
                </button>
                <button type="button" className="vlc-chip" onClick={() => (playSfx('tap', sfx), ultronMedia.next())}>
                  <SkipForward size={14} /> Next
                </button>
                <button type="button" className={`vlc-chip ${panel === 'sleep' ? 'on' : ''}`} onClick={() => setPanel((p) => (p === 'sleep' ? null : 'sleep'))}>
                  <Moon size={14} /> {sleepLabel || 'Sleep'}
                </button>
              </>
            )}

            <button type="button" className={`vlc-chip ${panel === 'queue' ? 'on' : ''}`} onClick={() => setPanel((p) => (p === 'queue' ? null : 'queue'))}>
              <ListVideo size={14} /> Up Next ({snap.tracks.length})
            </button>
          </div>
        </footer>
      )}

      {/* Floating Sub-Panels: 10-Band EQ / Subtitles / Sleep Timer / Queue / Auto-VPN Shield */}
      {panel && !locked && (
        <div className="vlc-drawer" role="region" aria-label="Player options">
          <div className="vlc-drawer-hd">
            <b>
              {panel === 'eq' && '10-Band Pro Equalizer & 200% Boost'}
              {panel === 'sub' && 'Subtitles (.SRT / .VTT)'}
              {panel === 'sleep' && 'Sleep Timer'}
              {panel === 'queue' && `Up Next Playlist (${snap.tracks.length})`}
              {panel === 'vpn' && 'Auto-VPN Privacy Shield'}
            </b>
            <button type="button" onClick={() => setPanel(null)} aria-label="Close panel"><X size={16} /></button>
          </div>

          {panel === 'eq' && (
            <div className="vlc-eq-box">
              <div className="vlc-boost-row">
                <span>Volume Boost</span>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={Math.round(snap.volume * 100)}
                  onChange={(e) => ultronMedia.setVolume(Number(e.target.value) / 100)}
                />
                <b>{Math.round(snap.volume * 100)}%</b>
              </div>
              <div className="vlc-presets">
                {EQ_PRESET_KEYS.map((id) => (
                  <button key={id} type="button" className={snap.eq === id ? 'on' : ''} onClick={() => ultronMedia.setEq(id)}>
                    {EQ_PRESETS[id].label}
                  </button>
                ))}
              </div>
              <div className="vlc-bands">
                {snap.eqBands.map((db, idx) => (
                  <label key={EQ_BAND_LABELS[idx]} className="vlc-band">
                    <small>{db > 0 ? `+${db.toFixed(0)}` : db.toFixed(0)}</small>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={db}
                      onChange={(e) => ultronMedia.setEqBand(idx, Number(e.target.value))}
                    />
                    <span>{EQ_BAND_LABELS[idx]}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {panel === 'sub' && (
            <div className="vlc-sub-box">
              <div className="vlc-row">
                <button type="button" className="vlc-act" onClick={() => subInputRef.current?.click()}>
                  Load .SRT / .VTT File
                </button>
                {snap.subtitles.length > 0 && (
                  <button type="button" className="vlc-sec" onClick={() => ultronMedia.clearSubtitles()}>
                    Remove ({snap.subtitleName})
                  </button>
                )}
              </div>
              <div className="vlc-row">
                <span>Sync offset: <b>{snap.subtitleOffset >= 0 ? `+${snap.subtitleOffset}s` : `${snap.subtitleOffset}s`}</b></span>
                <button type="button" className="vlc-sec" onClick={() => ultronMedia.setSubtitleOffset(snap.subtitleOffset - 0.5)}>-0.5s</button>
                <button type="button" className="vlc-sec" onClick={() => ultronMedia.setSubtitleOffset(0)}>0s</button>
                <button type="button" className="vlc-sec" onClick={() => ultronMedia.setSubtitleOffset(snap.subtitleOffset + 0.5)}>+0.5s</button>
              </div>
              <div className="vlc-row">
                <span>Text size:</span>
                {(['sm', 'md', 'lg'] as const).map((sz) => (
                  <button key={sz} type="button" className={`vlc-sec ${subSize === sz ? 'on' : ''}`} onClick={() => setSubSize(sz)}>
                    {sz.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}

          {panel === 'sleep' && (
            <div className="vlc-row wrap">
              {[null, 15, 30, 45, 60, 'track' as const].map((opt) => (
                <button
                  key={String(opt)}
                  type="button"
                  className="vlc-sec"
                  onClick={() => {
                    ultronMedia.setSleepTimer(opt);
                    flashToast(opt === null ? 'Sleep timer off' : opt === 'track' ? 'Will pause after this video' : `Sleep timer: ${opt} min`);
                    setPanel(null);
                  }}
                >
                  {opt === null ? 'Off' : opt === 'track' ? 'End of Video' : `${opt} min`}
                </button>
              ))}
            </div>
          )}

          {panel === 'queue' && (
            <ul className="vlc-qlist">
              {snap.tracks.map((tr, i) => (
                <li key={tr.id} className={i === snap.index ? 'on' : ''}>
                  <button type="button" onClick={() => (ultronMedia.playTrack(i), setPanel(null))}>
                    {tr.thumbUrl && <img src={tr.thumbUrl} alt="" />}
                    <span>
                      <b>{tr.title}</b>
                      <small>{tr.artist}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {panel === 'vpn' && (
            <div className="vlc-sub-box">
              <p className="vlc-note">
                {vpn.active
                  ? 'Encrypted Android System VPN tunnel is ACTIVE. All video streams and searches are routed through your VPN.'
                  : 'Ultron Privacy Shield (no-cookie embed + multi-source search) is ON. For full encrypted IP-tunnel VPN, connect your VPN or enable Android Always-On VPN below:'}
              </p>
              <div className="vlc-row wrap">
                <button
                  type="button"
                  className="vlc-act"
                  onClick={() =>
                    void launchVpnApp().then((res) => {
                      flashToast(res.action === 'launched' ? `Opening ${res.name}…` : 'Install free 1.1.1.1 WARP VPN');
                    })
                  }
                >
                  {vpn.installedName ? `Connect ${vpn.installedName}` : 'Get Free 1.1.1.1 WARP VPN'}
                </button>
                <button type="button" className="vlc-sec" onClick={() => void openVpnSettings()}>
                  Android Always-On VPN
                </button>
                <button
                  type="button"
                  className={`vlc-sec ${snap.autoVpnShield ? 'on' : ''}`}
                  onClick={() => ultronMedia.setAutoVpnShield(!snap.autoVpnShield)}
                >
                  Auto-VPN Guard: {snap.autoVpnShield ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const VLC_CSS = `
.vlc{position:fixed;inset:0;z-index:80;background:#000;color:#fff;display:flex;flex-direction:column;user-select:none;touch-action:none}
.vlc-stage{position:relative;flex:1;width:100%;height:100%;display:grid;place-items:center;overflow:hidden;background:#000}
.vlc-video{width:100%;height:100%;background:#000}
.vlc-video.aspect-fit{object-fit:contain}
.vlc-video.aspect-fill{object-fit:cover}
.vlc-video.aspect-16-9{aspect-ratio:16/9;object-fit:cover;max-height:100%}
.vlc-video.aspect-4-3{aspect-ratio:4/3;object-fit:cover;max-height:100%}
.vlc-video.aspect-stretch{object-fit:fill}
.vlc-iframe{width:100%;height:100%;border:0;background:#000;padding-top:54px;padding-bottom:58px}
.vlc.land .vlc-iframe{padding-top:46px;padding-bottom:46px}
.vlc-subs{position:absolute;left:16px;right:16px;bottom:84px;text-align:center;pointer-events:none;font-weight:600;line-height:1.35;text-shadow:0 2px 8px #000;white-space:pre-line;padding:6px 12px;border-radius:10px;background:rgba(0,0,0,.62);width:fit-content;max-width:92%;margin:0 auto}
.vlc-subs.sz-sm{font-size:13px}.vlc-subs.sz-md{font-size:16px}.vlc-subs.sz-lg{font-size:21px}
.vlc-hud{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 20px;border-radius:20px;background:rgba(8,8,14,.84);border:1px solid color-mix(in srgb,var(--acc,#ff2a1f) 70%,#fff);backdrop-filter:blur(12px);font:600 15px "JetBrains Mono Variable",ui-monospace,monospace;pointer-events:none;z-index:5}
.vlc-hud-bar{width:110px;height:5px;border-radius:4px;background:rgba(255,255,255,.18);overflow:hidden}
.vlc-hud-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--acc,#ff2a1f),var(--warm,#ff9a5a))}
.vlc-toast{position:absolute;top:68px;left:50%;transform:translateX(-50%);padding:7px 14px;border-radius:14px;background:rgba(12,12,18,.88);border:1px solid rgba(255,255,255,.16);font-size:12.5px;z-index:6;pointer-events:none}
.vlc-unlock{position:absolute;top:28px;left:18px;z-index:7;display:inline-flex;align-items:center;gap:6px;padding:9px 14px;border-radius:18px;border:1px solid var(--acc,#ff2a1f);background:rgba(0,0,0,.78);color:#fff;font-size:13px;font-weight:600}
.vlc-top{position:absolute;top:0;left:0;right:0;z-index:4;display:flex;align-items:center;gap:6px;padding:max(10px,env(safe-area-inset-top)) 10px 10px;background:linear-gradient(180deg,rgba(0,0,0,.86),rgba(0,0,0,.35) 75%,transparent)}
.vlc-meta{flex:1;min-width:0;padding:0 4px}
.vlc-meta b{display:block;font-size:14.5px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vlc-meta small{display:block;font-size:11px;color:rgba(255,255,255,.68);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vlc-ico{flex:none;width:36px;height:36px;border:0;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;display:grid;place-items:center}
.vlc-pill{flex:none;display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 10px;border-radius:15px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font:600 10.5px "JetBrains Mono Variable",ui-monospace,monospace}
.vlc-pill.ok{border-color:#22c55e;background:rgba(34,197,94,.22);color:#86efac}
.vlc-pill.shield{border-color:#38bdf8;background:rgba(56,189,248,.2);color:#bae6fd}
.vlc-center{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:4;display:flex;align-items:center;gap:14px;pointer-events:auto}
.vlc-cbtn{position:relative;width:48px;height:48px;border:1px solid rgba(255,255,255,.22);border-radius:50%;background:rgba(0,0,0,.55);backdrop-filter:blur(8px);color:#fff;display:grid;place-items:center}
.vlc-cbtn span{position:absolute;font:700 9px "JetBrains Mono Variable",monospace;margin-top:2px}
.vlc-play{width:68px;height:68px;border:0;border-radius:50%;background:linear-gradient(145deg,var(--acc,#ff2a1f),color-mix(in srgb,var(--acc,#ff2a1f) 70%,#000));color:#fff;display:grid;place-items:center;box-shadow:0 0 28px color-mix(in srgb,var(--acc,#ff2a1f) 60%,transparent)}
.vlc-bot{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;flex-direction:column;gap:8px;padding:12px 12px max(12px,env(safe-area-inset-bottom));background:linear-gradient(0deg,rgba(0,0,0,.9),rgba(0,0,0,.45) 75%,transparent)}
.vlc-seek{display:flex;align-items:center;gap:10px;font:600 11.5px "JetBrains Mono Variable",ui-monospace,monospace;color:rgba(255,255,255,.85)}
.vlc-seek input{flex:1;accent-color:var(--acc,#ff2a1f);height:4px}
.vlc-bar{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
.vlc-chip{flex:none;display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 11px;border-radius:16px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#fff;font:500 12px var(--hud-font,"Geist Variable",sans-serif)}
.vlc-chip.on{border-color:var(--acc,#ff2a1f);background:color-mix(in srgb,var(--acc,#ff2a1f) 32%,rgba(0,0,0,.6))}
.vlc-drawer{position:absolute;left:12px;right:12px;bottom:76px;max-height:54vh;overflow:auto;z-index:7;padding:14px;border-radius:20px;background:rgba(12,12,18,.94);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(18px);display:flex;flex-direction:column;gap:12px}
.vlc-drawer-hd{display:flex;align-items:center;justify-content:space-between;gap:8px}
.vlc-drawer-hd b{font-size:14px}
.vlc-drawer-hd button{width:28px;height:28px;border:0;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;display:grid;place-items:center}
.vlc-eq-box{display:flex;flex-direction:column;gap:10px}
.vlc-boost-row{display:flex;align-items:center;gap:10px;font-size:12.5px}
.vlc-boost-row input{flex:1;accent-color:var(--acc,#ff2a1f)}
.vlc-boost-row b{min-width:44px;text-align:right;font-family:"JetBrains Mono Variable",monospace;color:var(--warm,#ff9a5a)}
.vlc-presets{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
.vlc-presets button{flex:none;height:28px;padding:0 10px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:rgba(255,255,255,.78);font-size:11.5px}
.vlc-presets button.on{border-color:var(--acc,#ff2a1f);background:color-mix(in srgb,var(--acc,#ff2a1f) 30%,transparent);color:#fff}
.vlc-bands{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
.vlc-band{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:10.5px;color:rgba(255,255,255,.72)}
.vlc-band input{width:100%;accent-color:var(--acc,#ff2a1f)}
.vlc-band small{font-family:"JetBrains Mono Variable",monospace;color:var(--warm,#ff9a5a)}
.vlc-sub-box{display:flex;flex-direction:column;gap:10px}
.vlc-row{display:flex;align-items:center;gap:8px;font-size:13px}
.vlc-row.wrap{flex-wrap:wrap}
.vlc-act{height:36px;padding:0 14px;border:0;border-radius:12px;background:var(--acc,#ff2a1f);color:#fff;font-weight:600;font-size:12.5px}
.vlc-sec{height:34px;padding:0 12px;border:1px solid rgba(255,255,255,.18);border-radius:12px;background:rgba(255,255,255,.06);color:#fff;font-size:12.5px}
.vlc-sec.on{border-color:var(--acc,#ff2a1f);background:color-mix(in srgb,var(--acc,#ff2a1f) 28%,transparent)}
.vlc-note{margin:0;font-size:12.5px;line-height:1.45;color:rgba(255,255,255,.78)}
.vlc-qlist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.vlc-qlist li button{width:100%;display:flex;align-items:center;gap:10px;padding:6px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.04);color:#fff;text-align:left}
.vlc-qlist li.on button{border-color:var(--acc,#ff2a1f);background:color-mix(in srgb,var(--acc,#ff2a1f) 20%,transparent)}
.vlc-qlist img{width:64px;height:38px;border-radius:8px;object-fit:cover;flex:none}
.vlc-qlist b{display:block;font-size:13px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vlc-qlist small{display:block;font-size:11px;color:rgba(255,255,255,.65)}
`;
