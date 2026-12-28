import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Disc3,
  ExternalLink,
  Film,
  FolderPlus,
  Globe,
  Link2,
  Maximize2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Repeat,
  Repeat1,
  Search,
  Shield,
  ShieldCheck,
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
  EQ_BAND_LABELS,
  EQ_PRESETS,
  EQ_PRESET_KEYS,
  PLAYBACK_RATES,
  cleanTrackName,
  deviceItemToTrack,
  formatBytes,
  formatTime,
  onlineVideoToTrack,
  ultronMedia,
  type MediaSnapshot,
} from '../lib/mediaPlayer';
import { onPhone } from '../lib/phone';
import {
  controlSystemMedia,
  getSystemMediaState,
  getVpnStatus,
  launchVpnApp,
  openExternalUrl,
  openNotificationAccessSettings,
  openVpnSettings,
  requestMediaPermission,
  scanLocalMedia,
  searchOnlineVideos,
  type DeviceMediaItem,
  type SystemMediaState,
  type VpnStatus,
} from '../lib/pro';
import { playSfx } from '../lib/sfx';

type DeckTab = 'videos' | 'search' | 'audio' | 'synth' | 'system';

const QUICK_SEARCHES = ['Tamil New Songs', 'Movie Trailers 4K', 'Lo-Fi Beats', 'Tech Reviews', 'Comedy Clips'];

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
      const size = canvas.clientWidth || 196;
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

      ctx.strokeStyle = acc;
      ctx.globalAlpha = active ? 0.35 : 0.16;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.arc(c, c, innerR - 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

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
 * Full Futuristic Ultron Cinema & Audio Studio (Video Library, Online Video Search,
 * Auto-VPN Privacy Shield, 10-Band Pro Graphic EQ, 200% Boost, Streams, Cyber Synth & System Sync).
 */
export function HoloMediaDeck({ sfx = true }: { sfx?: boolean }) {
  const snap = useUltronMedia();
  const [tab, setTab] = useState<DeckTab>(() =>
    snap.searchResults.length > 0
      ? 'search'
      : snap.mode === 'ambient'
        ? 'synth'
        : 'videos',
  );
  const [sys, setSys] = useState<SystemMediaState>({
    hasSessionAccess: false,
    hasSession: false,
    playing: false,
    volume: 65,
  });
  const [vpn, setVpn] = useState<VpnStatus>({ active: false, installedPkg: '', installedName: '' });
  const [vpnMsg, setVpnMsg] = useState('');

  // Local MediaStore Library state
  const [mediaGranted, setMediaGranted] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [phoneVideos, setPhoneVideos] = useState<DeviceMediaItem[]>([]);
  const [phoneAudios, setPhoneAudios] = useState<DeviceMediaItem[]>([]);
  const [videoFilter, setVideoFilter] = useState('');
  const [activeFolder, setActiveFolder] = useState('All');

  // Online Video Search & Stream URL state
  const [queryInput, setQueryInput] = useState(snap.searchQuery);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [streamInput, setStreamInput] = useState('');
  const [showUrlBox, setShowUrlBox] = useState(false);
  const [show10Band, setShow10Band] = useState(false);

  const videoPickerRef = useRef<HTMLInputElement>(null);
  const audioPickerRef = useRef<HTMLInputElement>(null);
  const m3uPickerRef = useRef<HTMLInputElement>(null);

  const pollSys = () => void getSystemMediaState().then(setSys);
  const pollVpn = () => void getVpnStatus().then(setVpn);

  const refreshLibrary = async () => {
    if (!onPhone()) return;
    setScanning(true);
    try {
      const res = await scanLocalMedia();
      setMediaGranted(res.granted);
      setPhoneVideos(res.videos || []);
      setPhoneAudios(res.audios || []);
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (!onPhone()) return;
    pollSys();
    pollVpn();
    void refreshLibrary();
    const id = setInterval(() => {
      if (!document.hidden && tab === 'system') pollSys();
      if (!document.hidden && tab === 'search') pollVpn();
    }, 3000);
    return () => clearInterval(id);
  }, [tab]);

  useEffect(() => {
    if (snap.searchQuery && snap.searchQuery !== queryInput) {
      setQueryInput(snap.searchQuery);
    }
  }, [snap.searchQuery]);

  const folders = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const v of phoneVideos) if (v.folder) set.add(v.folder);
    return Array.from(set);
  }, [phoneVideos]);

  const filteredVideos = useMemo(() => {
    const q = videoFilter.trim().toLowerCase();
    return phoneVideos.filter((v) => {
      if (activeFolder !== 'All' && v.folder !== activeFolder) return false;
      if (!q) return true;
      return v.title.toLowerCase().includes(q) || (v.folder || '').toLowerCase().includes(q);
    });
  }, [phoneVideos, activeFolder, videoFilter]);

  const runOnlineSearch = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q) return;
    playSfx('tap', sfx);
    setQueryInput(q);
    setSearching(true);
    setSearchError('');
    try {
      const results = await searchOnlineVideos(q, 14);
      ultronMedia.setSearchResults(q, results);
      if (!results.length) {
        setSearchError(onPhone() ? 'No online videos found. Check internet or try another search term.' : 'Online video search runs directly on the Android app.');
      }
    } catch {
      setSearchError('Could not fetch online videos right now.');
    } finally {
      setSearching(false);
    }
  };

  const onSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runOnlineSearch(queryInput);
  };

  const onAddUrl = (e: FormEvent) => {
    e.preventDefault();
    if (ultronMedia.addStreamUrl(streamInput)) {
      setStreamInput('');
      setShowUrlBox(false);
    }
  };

  const onPickM3u = (file?: File) => {
    if (!file) return;
    void file.text().then((txt) => {
      const count = ultronMedia.importM3u(txt);
      if (!count) setSearchError('No valid http(s) stream entries found in that M3U file.');
    });
  };

  const playPhoneVideoAt = (idx: number) => {
    playSfx('wake', sfx);
    const tracks = filteredVideos.map(deviceItemToTrack);
    ultronMedia.playQueue(tracks, idx, true);
  };

  const playPhoneAudioAt = (idx: number) => {
    playSfx('wake', sfx);
    const tracks = phoneAudios.map(deviceItemToTrack);
    ultronMedia.playQueue(tracks, idx, false);
  };

  const playOnlineAt = (idx: number) => {
    playSfx('wake', sfx);
    const tracks = snap.searchResults.map(onlineVideoToTrack);
    ultronMedia.playQueue(tracks, idx, true);
  };

  const handleGrantLibrary = async () => {
    playSfx('tap', sfx);
    await requestMediaPermission();
    setTimeout(() => void refreshLibrary(), 1200);
  };

  const handleConnectVpn = async () => {
    playSfx('tap', sfx);
    const res = await launchVpnApp();
    setVpnMsg(
      res.action === 'launched'
        ? `Opened ${res.name} — toggle Connect to activate encrypted VPN.`
        : 'Opened free Cloudflare 1.1.1.1 WARP VPN installer.',
    );
    setTimeout(pollVpn, 2000);
  };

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
        : 'Ultron Cinema Studio';
  const deckSubtitle = isSysView
    ? [sys.artist, sys.sourceApp].filter(Boolean).join(' · ') || 'Control Spotify, YouTube Music & phone audio'
    : activeTrack
      ? activeTrack.artist
      : activeAmbient
        ? `${activeAmbient.subtitle} · ${activeAmbient.bpm}`
        : 'Local videos, online video search, streams & 10-band EQ';
  const deckBadge = isSysView
    ? sys.sourceApp
      ? `SYS·LINK // ${sys.sourceApp.toUpperCase()}`
      : 'SYS·MEDIA // ANDROID AUDIO'
    : snap.mode === 'ambient'
      ? `OFFLINE SYNTH // ${EQ_PRESETS[snap.eq].label.toUpperCase()}`
      : `ULTRON CINEMA // ${EQ_PRESETS[snap.eq].label.toUpperCase()} · ${snap.rate}× · ${Math.round(snap.volume * 100)}%`;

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

  const nextRate = () => {
    playSfx('tap', sfx);
    const i = PLAYBACK_RATES.indexOf(snap.rate as (typeof PLAYBACK_RATES)[number]);
    ultronMedia.setRate(PLAYBACK_RATES[(i + 1) % PLAYBACK_RATES.length]);
  };

  return (
    <div className="hm">
      <style>{MEDIA_CSS}</style>

      {/* Auto-VPN Privacy Shield Bar */}
      <div className={`hm-vpn ${vpn.active ? 'on' : snap.autoVpnShield ? 'shield' : ''}`}>
        <div className="hm-vpn-copy">
          {vpn.active ? <ShieldCheck size={16} aria-hidden /> : <Shield size={16} aria-hidden />}
          <span>
            <b>{vpn.active ? 'Encrypted VPN Active' : snap.autoVpnShield ? 'Auto-VPN Privacy Shield ON' : 'Auto-VPN Shield Off'}</b>
            <small>
              {vpn.active
                ? 'All video searches & streams are tunnel-protected'
                : vpn.installedName
                  ? `No-cookie privacy mode active · Tap to connect ${vpn.installedName}`
                  : 'No-cookie privacy mode active · Connect 1.1.1.1 WARP or Always-On VPN'}
            </small>
          </span>
        </div>
        <div className="hm-vpn-btns">
          <button
            type="button"
            className="hm-vpn-btn"
            onClick={() => (playSfx('tap', sfx), ultronMedia.setAutoVpnShield(!snap.autoVpnShield))}
          >
            {snap.autoVpnShield ? 'Auto ON' : 'Auto OFF'}
          </button>
          {onPhone() && !vpn.active && (
            <button type="button" className="hm-vpn-btn acc" onClick={() => void handleConnectVpn()}>
              {vpn.installedName ? 'Connect VPN' : 'Get VPN'}
            </button>
          )}
          {onPhone() && (
            <button type="button" className="hm-vpn-btn" onClick={() => void openVpnSettings()}>
              Always-On
            </button>
          )}
        </div>
      </div>
      {vpnMsg && <p className="hm-note">{vpnMsg}</p>}

      {/* 5-Tab Cinema Switcher */}
      <div className="hm-modes" role="tablist" aria-label="Media source">
        <button type="button" role="tab" aria-selected={tab === 'videos'} onClick={() => setTab('videos')}>
          <Film size={14} aria-hidden /> Videos
        </button>
        <button type="button" role="tab" aria-selected={tab === 'search'} onClick={() => setTab('search')}>
          <Globe size={14} aria-hidden /> Search
        </button>
        <button type="button" role="tab" aria-selected={tab === 'audio'} onClick={() => setTab('audio')}>
          <Disc3 size={14} aria-hidden /> Audio
        </button>
        <button type="button" role="tab" aria-selected={tab === 'synth'} onClick={() => setTab('synth')}>
          <Radio size={14} aria-hidden /> Synth
        </button>
        <button type="button" role="tab" aria-selected={tab === 'system'} onClick={() => setTab('system')}>
          <Smartphone size={14} aria-hidden /> Sync
        </button>
      </div>

      {/* TAB 1: PHONE VIDEOS LIBRARY */}
      {tab === 'videos' && (
        <div className="hm-panel">
          <input
            ref={videoPickerRef}
            type="file"
            accept="video/*,.mkv,.mp4,.webm,.mov,.avi,.3gp"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) ultronMedia.addLocalFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={m3uPickerRef}
            type="file"
            accept=".m3u,.m3u8,text/plain"
            hidden
            onChange={(e) => {
              onPickM3u(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div className="hm-add-row">
            <button type="button" className="hm-add-btn" onClick={() => videoPickerRef.current?.click()}>
              <FolderPlus size={16} aria-hidden /> Open Video File
            </button>
            <button type="button" className="hm-url-btn" onClick={() => setShowUrlBox((v) => !v)}>
              <Link2 size={16} aria-hidden /> Stream
            </button>
            {onPhone() && (
              <button type="button" className="hm-ico-btn" onClick={() => void refreshLibrary()} aria-label="Rescan phone videos">
                <RefreshCw size={15} className={scanning ? 'spin-ico' : ''} />
              </button>
            )}
          </div>

          {showUrlBox && (
            <form className="hm-url-form" onSubmit={onAddUrl}>
              <input
                value={streamInput}
                onChange={(e) => setStreamInput(e.target.value)}
                placeholder="Paste MP4, HLS (.m3u8), YouTube, or radio URL…"
                autoComplete="off"
              />
              <button type="submit" disabled={!streamInput.trim()}>Play</button>
              <button type="button" className="hm-m3u-btn" onClick={() => m3uPickerRef.current?.click()}>M3U</button>
            </form>
          )}

          {activeTrack && (activeTrack.mediaType === 'video' || activeTrack.mediaType === 'youtube') && !snap.cinemaOpen && (
            <button type="button" className="hm-resume-cinema" onClick={() => ultronMedia.setCinemaOpen(true)}>
              <Maximize2 size={15} /> Resume Fullscreen Cinema: <b>{activeTrack.title}</b>
            </button>
          )}

          {onPhone() && !mediaGranted && (
            <div className="hm-sys-card">
              <b>Scan All Videos &amp; Movies on Your Phone</b>
              <p>
                Allow Media Access once so Ultron lists every video folder (Camera, WhatsApp, Movies, Downloads) with instant seeking, swipe gestures, 10-band EQ &amp; subtitles.
              </p>
              <button type="button" className="hm-add-btn" onClick={() => void handleGrantLibrary()}>
                Allow Video &amp; Audio Library Access
              </button>
            </div>
          )}

          {phoneVideos.length > 0 && (
            <>
              <div className="hm-search-row">
                <Search size={15} aria-hidden />
                <input
                  value={videoFilter}
                  onChange={(e) => setVideoFilter(e.target.value)}
                  placeholder={`Filter ${phoneVideos.length} videos on this phone…`}
                />
              </div>

              <div className="hm-folders">
                {folders.map((f) => (
                  <button key={f} type="button" className={activeFolder === f ? 'on' : ''} onClick={() => setActiveFolder(f)}>
                    {f}
                  </button>
                ))}
              </div>

              <div className="hm-vgrid">
                {filteredVideos.map((v, idx) => (
                  <button key={v.id} type="button" className="hm-vcard" onClick={() => playPhoneVideoAt(idx)}>
                    <div className="hm-vthumb">
                      {v.thumbUrl ? <img src={v.thumbUrl} alt="" loading="lazy" /> : <Film size={26} />}
                      <span className="hm-vdur">{formatTime((v.durationMs || 0) / 1000)}</span>
                      {v.height ? <span className="hm-vres">{v.height >= 2160 ? '4K' : v.height >= 1080 ? '1080p' : `${v.height}p`}</span> : null}
                    </div>
                    <b>{cleanTrackName(v.title)}</b>
                    <small>{v.folder} · {formatBytes(v.sizeBytes)}</small>
                  </button>
                ))}
              </div>
            </>
          )}

          {mediaGranted && !scanning && phoneVideos.length === 0 && (
            <p className="hm-empty">
              No local videos found in Android MediaStore. Tap <b>Open Video File</b> above or switch to <b>Search</b> to watch online videos!
            </p>
          )}
        </div>
      )}

      {/* TAB 2: ONLINE VIDEO SEARCH & NETWORK STREAMS */}
      {tab === 'search' && (
        <div className="hm-panel">
          <form className="hm-url-form" onSubmit={onSearchSubmit}>
            <input
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search any online video (e.g. Leo trailer, Tamil songs)…"
              autoComplete="off"
            />
            <button type="submit" disabled={searching || !queryInput.trim()}>
              {searching ? '…' : 'Search'}
            </button>
          </form>

          <div className="hm-folders">
            {QUICK_SEARCHES.map((q) => (
              <button key={q} type="button" onClick={() => void runOnlineSearch(q)}>
                {q}
              </button>
            ))}
          </div>

          <form className="hm-url-form" onSubmit={onAddUrl}>
            <input
              value={streamInput}
              onChange={(e) => setStreamInput(e.target.value)}
              placeholder="Or paste direct MP4 / .m3u8 / YouTube link…"
              autoComplete="off"
            />
            <button type="submit" disabled={!streamInput.trim()}>Stream</button>
          </form>

          {searchError && <p className="hm-err">{searchError}</p>}

          {snap.searchResults.length > 0 ? (
            <ul className="hm-slist">
              {snap.searchResults.map((v, idx) => (
                <li key={v.videoId}>
                  <button type="button" className="hm-sitem" onClick={() => playOnlineAt(idx)}>
                    <div className="hm-sthumb">
                      <img src={v.thumbnail} alt="" loading="lazy" />
                      <span>{v.duration}</span>
                    </div>
                    <div className="hm-smeta">
                      <b>{v.title}</b>
                      <small>{v.channel}{v.views ? ` · ${v.views}` : ''}</small>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="hm-del"
                    onClick={() => void openExternalUrl(v.watchUrl)}
                    aria-label="Open externally"
                    title="Open externally"
                  >
                    <ExternalLink size={15} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hm-empty">
              Type or speak any video name — e.g. <b>“Leo trailer video play pannu”</b> or <b>“Tamil comedy video search pannu”</b> — Ultron searches &amp; plays it right inside Ultron Cinema!
            </p>
          )}
        </div>
      )}

      {/* AUDIO / SYNTH / SYSTEM HOLO-DISC STAGE */}
      {(tab === 'audio' || tab === 'synth' || tab === 'system') && (
        <>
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

          {!isSysView && snap.mode === 'track' && activeTrack?.mediaType !== 'youtube' && (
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

          {/* 200% Volume Boost & Speed Row */}
          <div className="hm-vol">
            <Volume2 size={17} aria-hidden />
            <input
              type="range"
              min={0}
              max={isSysView ? 100 : 200}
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
              aria-label="Media volume boost"
            />
            <output>{isSysView ? `${sys.volume}%` : `${Math.round(snap.volume * 100)}%`}</output>
            {!isSysView && (
              <button type="button" className="hm-rate" onClick={nextRate} aria-label="Playback speed">
                {snap.rate}×
              </button>
            )}
          </div>

          {/* 10-Band Pro Graphic Equalizer Strip */}
          {!isSysView && (
            <>
              <div className="hm-eq" role="group" aria-label="Equalizer presets">
                <button
                  type="button"
                  className={`hm-eq-toggle ${show10Band ? 'on' : ''}`}
                  onClick={() => (playSfx('tap', sfx), setShow10Band((v) => !v))}
                >
                  <Sliders size={13} aria-hidden /> 10-Band
                </button>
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
              {show10Band && (
                <div className="hm-10band">
                  {snap.eqBands.map((db, idx) => (
                    <label key={EQ_BAND_LABELS[idx]} className="hm-band">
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
              )}
            </>
          )}
        </>
      )}

      {/* TAB 3: PHONE AUDIO LIBRARY & QUEUE */}
      {tab === 'audio' && (
        <div className="hm-panel">
          <input
            ref={audioPickerRef}
            type="file"
            accept="audio/*,video/*"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) ultronMedia.addLocalFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="hm-add-row">
            <button type="button" className="hm-add-btn" onClick={() => audioPickerRef.current?.click()}>
              <FolderPlus size={16} aria-hidden /> Add Songs from Phone
            </button>
            {onPhone() && !mediaGranted && (
              <button type="button" className="hm-url-btn" onClick={() => void handleGrantLibrary()}>
                Scan Library
              </button>
            )}
          </div>

          {snap.tracks.length > 0 && (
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
          )}

          {phoneAudios.length > 0 && (
            <>
              <span className="hm-sec-lbl">Phone Music Library ({phoneAudios.length})</span>
              <ul className="hm-list">
                {phoneAudios.slice(0, 60).map((a, i) => (
                  <li key={a.id}>
                    <button type="button" className="hm-track-pick" onClick={() => playPhoneAudioAt(i)}>
                      <span className="hm-idx">{String(i + 1).padStart(2, '0')}</span>
                      <span className="hm-tmeta">
                        <b>{cleanTrackName(a.title)}</b>
                        <small>{a.artist || 'On this phone'} · {formatTime((a.durationMs || 0) / 1000)}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {!snap.tracks.length && !phoneAudios.length && (
            <p className="hm-empty">
              Pick MP3, M4A, WAV or FLAC files or tap <b>Scan Library</b> to play all songs on your phone with 10-band EQ &amp; 200% boost.
            </p>
          )}
        </div>
      )}

      {/* TAB 4: CYBER SYNTH */}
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

      {/* TAB 5: SYSTEM SYNC */}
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
 * Floating Futuristic Mini-Player Bar on the main HUD screen when audio or minimized video is playing.
 */
export function HoloMiniPlayer({
  onOpen,
  sfx = true,
}: {
  onOpen: () => void;
  sfx?: boolean;
}) {
  const snap = useUltronMedia();
  if (snap.mode === 'idle' || snap.cinemaOpen) return null;

  const track = snap.mode === 'track' && snap.index >= 0 ? snap.tracks[snap.index] : null;
  const amb = snap.mode === 'ambient' ? AMBIENT_CHANNELS.find((c) => c.id === snap.ambientId) : null;
  const isVideo = track?.mediaType === 'video' || track?.mediaType === 'youtube';
  const title = track?.title ?? amb?.title ?? 'Ultron Media';
  const sub = isVideo
    ? 'Tap to expand Ultron Cinema'
    : track
      ? `${formatTime(snap.currentTime)} / ${formatTime(snap.duration)}`
      : amb?.bpm ?? 'HOLO AUDIO';

  return (
    <div className="hm-mini" role="region" aria-label="Now playing">
      <style>{MINI_CSS}</style>
      <button
        type="button"
        className="hm-mini-main"
        onClick={() => {
          playSfx('tap', sfx);
          if (isVideo) ultronMedia.setCinemaOpen(true);
          else onOpen();
        }}
      >
        <span className={`hm-mini-disc ${snap.playing ? 'spin' : ''}`} aria-hidden>
          {isVideo ? <Film size={18} /> : <Disc3 size={20} />}
        </span>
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
      <button type="button" className="hm-mini-btn" onClick={() => (playSfx('tap', sfx), ultronMedia.stop())} aria-label="Stop media">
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
.hm{display:flex;flex-direction:column;gap:12px;padding-bottom:10px}
.hm-vpn{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:16px;border:1px solid var(--edge);background:rgba(255,255,255,.04)}
.hm-vpn.on{border-color:rgba(34,197,94,.6);background:rgba(34,197,94,.12)}
.hm-vpn.shield{border-color:rgba(56,189,248,.5);background:rgba(56,189,248,.09)}
.hm-vpn-copy{display:flex;align-items:flex-start;gap:8px;color:var(--text)}
.hm-vpn.on .hm-vpn-copy svg{color:#4ade80;flex:none;margin-top:2px}
.hm-vpn.shield .hm-vpn-copy svg{color:#38bdf8;flex:none;margin-top:2px}
.hm-vpn-copy b{display:block;font-size:13px;line-height:1.2}
.hm-vpn-copy small{display:block;font-size:11.5px;color:var(--muted);margin-top:2px}
.hm-vpn-btns{display:flex;gap:6px;flex-wrap:wrap}
.hm-vpn-btn{height:28px;padding:0 10px;border-radius:10px;border:1px solid var(--edge);background:rgba(255,255,255,.06);color:var(--text);font-size:11.5px;font-weight:600}
.hm-vpn-btn.acc{border-color:var(--acc);background:color-mix(in srgb,var(--acc) 30%,transparent);color:#fff}
.hm-note{margin:-4px 0 0;font-size:12px;color:#7dd3fc}
.hm-modes{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;padding:4px;border-radius:18px;background:rgba(255,255,255,.05);border:1px solid var(--edge)}
.hm-modes button{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:36px;border:0;border-radius:13px;background:none;color:var(--muted);font:500 11.5px var(--hud-font,"Geist Variable",sans-serif);transition:background .2s,color .2s;padding:0 2px}
.hm-modes button[aria-selected=true]{background:color-mix(in srgb,var(--acc) 26%,var(--card,#1d0b0b));color:#fff;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--acc) 70%,#fff)}
.hm-stage{display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:4px 4px 2px}
.hm-disc-wrap{position:relative;width:184px;height:184px;display:grid;place-items:center;margin-bottom:2px}
.hm-spec{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.hm-disc{width:118px;height:118px;border-radius:50%;padding:4px;background:conic-gradient(from 0deg,var(--acc),rgba(255,255,255,.15),var(--warm),rgba(255,255,255,.1),var(--acc));box-shadow:0 0 32px color-mix(in srgb,var(--acc) 45%,transparent),inset 0 0 18px rgba(0,0,0,.8);display:grid;place-items:center;overflow:hidden}
.hm-disc-wrap.spin .hm-disc{animation:jv-rot 7s linear infinite}
.hm-art{width:100%;height:100%;border-radius:50%;object-fit:cover}
.hm-core{position:relative;width:100%;height:100%;border-radius:50%;background:radial-gradient(circle at 38% 35%,#221318,#060408 68%);display:grid;place-items:center}
.hm-ring{position:absolute;border-radius:50%;border:1px solid color-mix(in srgb,var(--acc) 55%,transparent)}
.hm-r1{inset:14px;border-style:dashed;opacity:.7}.hm-r2{inset:28px;border-color:color-mix(in srgb,var(--warm) 65%,transparent);opacity:.85}
.hm-spindle{width:22px;height:22px;border-radius:50%;background:radial-gradient(circle,#fff,var(--warm) 45%,var(--acc));box-shadow:0 0 16px var(--acc)}
.hm-badge{font:600 10px/1 "JetBrains Mono Variable",ui-monospace,monospace;letter-spacing:.12em;color:color-mix(in srgb,var(--warm) 72%,var(--text));opacity:.9}
.hm-title{margin:2px 0 0;font:600 18px/1.2 var(--hud-font,"Geist Variable",sans-serif);color:var(--text);max-width:26ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-sub{margin:0;font-size:12.5px;color:var(--muted);max-width:36ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-err{margin:2px 0 0;font-size:12.5px;color:#ff8a80}
.hm-seek{display:flex;align-items:center;gap:10px;font:500 11.5px "JetBrains Mono Variable",ui-monospace,monospace;color:var(--muted)}
.hm-seek input{flex:1;accent-color:var(--acc);height:4px}
.hm-controls{display:flex;align-items:center;justify-content:center;gap:14px}
.hm-ctl{width:44px;height:44px;border:1px solid var(--edge);border-radius:50%;background:rgba(255,255,255,.05);color:var(--text);display:grid;place-items:center}
.hm-ctl.on{border-color:var(--acc);color:var(--warm);background:color-mix(in srgb,var(--acc) 18%,transparent)}
.hm-ctl-spacer{width:44px;height:44px}
.hm-play{width:60px;height:60px;border:0;border-radius:50%;color:#fff;background:linear-gradient(145deg,color-mix(in srgb,var(--acc) 85%,var(--warm)),color-mix(in srgb,var(--acc) 70%,#000));box-shadow:0 0 28px color-mix(in srgb,var(--acc) 55%,transparent),inset 0 1px 1px rgba(255,255,255,.45);display:grid;place-items:center}
.hm-vol{display:flex;align-items:center;gap:10px;padding:8px 12px;border:1px solid var(--edge);border-radius:16px;background:rgba(255,255,255,.04);color:var(--muted)}
.hm-vol input{flex:1;accent-color:var(--acc)}
.hm-vol output{min-width:42px;text-align:right;font:600 12px "JetBrains Mono Variable",ui-monospace,monospace;color:var(--warm)}
.hm-rate{border:1px solid var(--edge);border-radius:10px;padding:4px 9px;background:rgba(255,255,255,.08);color:var(--text);font:600 11.5px "JetBrains Mono Variable",ui-monospace,monospace}
.hm-eq{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none}
.hm-eq button{flex:none;height:30px;padding:0 11px;border:1px solid var(--edge);border-radius:15px;background:rgba(255,255,255,.04);color:var(--muted);font:500 12px var(--hud-font,"Geist Variable",sans-serif);display:inline-flex;align-items:center;gap:4px}
.hm-eq button.on{border-color:color-mix(in srgb,var(--acc) 80%,#fff);background:color-mix(in srgb,var(--acc) 24%,transparent);color:#fff}
.hm-10band{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;padding:10px;border-radius:16px;border:1px solid var(--edge);background:rgba(255,255,255,.03)}
.hm-band{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10.5px;color:var(--muted)}
.hm-band small{font-family:"JetBrains Mono Variable",monospace;color:var(--warm)}
.hm-band input{width:100%;accent-color:var(--acc)}
.hm-panel{display:flex;flex-direction:column;gap:10px}
.hm-add-row{display:flex;gap:6px}
.hm-add-btn{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:7px;height:42px;padding:0 12px;border:1px solid color-mix(in srgb,var(--acc) 65%,#fff);border-radius:14px;background:color-mix(in srgb,var(--acc) 22%,var(--card,#1d0b0b));color:#fff;font:500 13px var(--hud-font,"Geist Variable",sans-serif)}
.hm-url-btn{flex:none;display:inline-flex;align-items:center;gap:5px;height:42px;padding:0 12px;border:1px solid var(--edge);border-radius:14px;background:rgba(255,255,255,.05);color:var(--text);font:500 12.5px var(--hud-font,"Geist Variable",sans-serif)}
.hm-ico-btn{flex:none;width:42px;height:42px;border:1px solid var(--edge);border-radius:14px;background:rgba(255,255,255,.05);color:var(--text);display:grid;place-items:center}
.spin-ico{animation:jv-rot 1s linear infinite}
.hm-url-form{display:flex;gap:6px}
.hm-url-form input{flex:1;min-width:0;height:40px;padding:0 12px;border:1px solid var(--edge);border-radius:13px;background:var(--card,#1d0b0b);color:var(--text);font-size:13.5px}
.hm-url-form button{flex:none;height:40px;padding:0 14px;border:0;border-radius:13px;background:var(--acc);color:#fff;font-weight:600;font-size:13px}
.hm-url-form .hm-m3u-btn{background:rgba(255,255,255,.08);border:1px solid var(--edge);color:var(--text)}
.hm-resume-cinema{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:14px;border:1px solid var(--acc);background:color-mix(in srgb,var(--acc) 20%,transparent);color:#fff;font-size:13px;text-align:left}
.hm-resume-cinema b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-search-row{display:flex;align-items:center;gap:8px;padding:0 12px;height:38px;border:1px solid var(--edge);border-radius:13px;background:rgba(255,255,255,.04);color:var(--muted)}
.hm-search-row input{flex:1;min-width:0;border:0;background:none;color:var(--text);font-size:13.5px;outline:none}
.hm-folders{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
.hm-folders button{flex:none;height:30px;padding:0 12px;border-radius:15px;border:1px solid var(--edge);background:rgba(255,255,255,.04);color:var(--muted);font-size:12px}
.hm-folders button.on{border-color:var(--acc);background:color-mix(in srgb,var(--acc) 24%,transparent);color:#fff}
.hm-vgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.hm-vcard{display:flex;flex-direction:column;gap:4px;padding:6px;border:1px solid var(--edge);border-radius:14px;background:rgba(255,255,255,.03);color:var(--text);text-align:left;overflow:hidden}
.hm-vthumb{position:relative;width:100%;aspect-ratio:16/9;border-radius:10px;overflow:hidden;background:#0a0a10;display:grid;place-items:center;color:var(--muted)}
.hm-vthumb img{width:100%;height:100%;object-fit:cover}
.hm-vdur{position:absolute;right:5px;bottom:5px;padding:2px 6px;border-radius:6px;background:rgba(0,0,0,.78);font:600 10px "JetBrains Mono Variable",monospace;color:#fff}
.hm-vres{position:absolute;left:5px;top:5px;padding:2px 5px;border-radius:6px;background:color-mix(in srgb,var(--acc) 75%,#000);font:700 9.5px "JetBrains Mono Variable",monospace;color:#fff}
.hm-vcard b{font-size:12.5px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 2px}
.hm-vcard small{font-size:11px;color:var(--muted);padding:0 2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-slist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.hm-slist li{display:flex;align-items:center;gap:6px;padding:6px;border:1px solid var(--edge);border-radius:14px;background:rgba(255,255,255,.03)}
.hm-sitem{flex:1;min-width:0;display:flex;align-items:center;gap:10px;border:0;background:none;color:var(--text);text-align:left;padding:0}
.hm-sthumb{position:relative;flex:none;width:96px;height:56px;border-radius:10px;overflow:hidden;background:#0a0a10}
.hm-sthumb img{width:100%;height:100%;object-fit:cover}
.hm-sthumb span{position:absolute;right:4px;bottom:4px;padding:1px 5px;border-radius:5px;background:rgba(0,0,0,.8);font:600 10px "JetBrains Mono Variable",monospace;color:#fff}
.hm-smeta{flex:1;min-width:0}
.hm-smeta b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;line-height:1.25}
.hm-smeta small{display:block;margin-top:3px;font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hm-sec-lbl{font:600 11px "JetBrains Mono Variable",monospace;letter-spacing:.08em;color:var(--muted);text-transform:uppercase;margin-top:4px}
.hm-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.hm-list li{display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--edge);border-radius:14px;background:rgba(255,255,255,.03)}
.hm-list li.on{border-color:color-mix(in srgb,var(--acc) 75%,#fff);background:color-mix(in srgb,var(--acc) 16%,transparent)}
.hm-track-pick{flex:1;min-width:0;display:flex;align-items:center;gap:10px;border:0;background:none;color:var(--text);text-align:left;padding:4px}
.hm-idx{flex:none;width:22px;text-align:center;font:600 12px "JetBrains Mono Variable",ui-monospace,monospace;color:var(--warm)}
.hm-tmeta{flex:1;min-width:0}
.hm-tmeta b{display:block;font:500 13.5px/1.25 var(--hud-font,"Geist Variable",sans-serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hm-tmeta small{display:block;font-size:11.5px;color:var(--muted)}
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
.hm-sys-card p{margin:0;font-size:13px;line-height:1.45;color:var(--muted)}
.hm-empty{margin:4px 0;text-align:center;font-size:13px;line-height:1.5;color:var(--muted)}
.hm-eqbars{display:inline-flex;align-items:flex-end;gap:2.5px;height:13px}
.hm-eqbars i{width:2.5px;height:100%;border-radius:2px;background:var(--warm);transform-origin:bottom;animation:ph-bar .55s ease-in-out infinite alternate}
.hm-eqbars i:nth-child(2){animation-delay:-.3s}.hm-eqbars i:nth-child(3){animation-delay:-.15s}
`;
