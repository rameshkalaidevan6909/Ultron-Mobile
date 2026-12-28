/**
 * Ultron Mobile v1.3.0 — Futuristic Holographic Media Engine.
 * Supports:
 * 1. Local Phone Audio Files & Playlists (MP3, M4A, WAV, FLAC, OGG) + custom Stream URLs
 * 2. 4 Procedural Offline Cyber Soundscapes (zero internet, zero ads, instant play)
 * 3. Live 3-Band Web Audio Equalizer (Flat, Bass Boost, Cyber 3D, Vocal, Night)
 * 4. Real-time FFT Spectrum Analyser for the Holographic Holo-Disc visualizer
 */

export type EqPresetId = 'flat' | 'bass' | 'cyber' | 'vocal' | 'night';
export type RepeatMode = 'off' | 'all' | 'one';
export type AmbientChannelId = 'synthwave' | 'deepfocus' | 'lofi_rain' | 'stark_pulse';

export type MediaTrack = {
  id: string;
  title: string;
  artist: string;
  url: string;
  kind: 'local' | 'stream';
};

export type EqPreset = {
  id: EqPresetId;
  label: string;
  low: number; // dB at 110 Hz
  mid: number; // dB at 1.2 kHz
  high: number; // dB at 6.5 kHz
};

export const EQ_PRESETS: Record<EqPresetId, EqPreset> = {
  flat: { id: 'flat', label: 'Flat', low: 0, mid: 0, high: 0 },
  bass: { id: 'bass', label: 'Bass+', low: 7.5, mid: -1, high: 2 },
  cyber: { id: 'cyber', label: 'Cyber 3D', low: 5.5, mid: 2.5, high: 6.5 },
  vocal: { id: 'vocal', label: 'Vocal', low: -2, mid: 5.5, high: 2.5 },
  night: { id: 'night', label: 'Night', low: 3, mid: -2.5, high: -4 },
};
export const EQ_PRESET_KEYS: EqPresetId[] = ['flat', 'bass', 'cyber', 'vocal', 'night'];

export type AmbientChannel = {
  id: AmbientChannelId;
  title: string;
  subtitle: string;
  bpm: string;
};

export const AMBIENT_CHANNELS: AmbientChannel[] = [
  { id: 'synthwave', title: 'Neon Synthwave', subtitle: 'Cyberpunk arpeggio & warm bass', bpm: '104 BPM' },
  { id: 'deepfocus', title: 'Deep Space Focus', subtitle: 'Harmonic orbital neural pad', bpm: 'AMBIENT' },
  { id: 'lofi_rain', title: 'Midnight Rain Lo-Fi', subtitle: 'Soft rain & warm Rhodes chords', bpm: '76 BPM' },
  { id: 'stark_pulse', title: 'Stark Lab Reactor', subtitle: 'Futuristic HUD pulse & sub-harmonic', bpm: '118 BPM' },
];

export type MediaSnapshot = {
  mode: 'idle' | 'track' | 'ambient';
  playing: boolean;
  tracks: MediaTrack[];
  index: number;
  ambientId: AmbientChannelId | null;
  currentTime: number;
  duration: number;
  volume: number; // 0..1
  rate: number; // 0.75..1.5
  shuffle: boolean;
  repeat: RepeatMode;
  eq: EqPresetId;
  error: string;
};

export function cleanTrackName(filename: string): string {
  return filename
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim() || 'Untitled Track';
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Detect voice/text commands targeting Ultron's built-in Holographic Media Player. */
export type MediaVoiceAction =
  | { type: 'open' }
  | { type: 'ambient'; channel: AmbientChannelId }
  | { type: 'stop' }
  | { type: 'next' }
  | { type: 'prev' };

export function parseMediaPlayerIntent(raw: string): MediaVoiceAction | null {
  const t = raw.trim().toLowerCase().replace(/[?!.,]+$/g, '');
  if (/^(?:open |show |launch )?(?:the |my )?(?:media|music|audio) player$|^(?:media|music|paatu|audio) player (?:open pannu|thira|podu|open)$/i.test(t)) {
    return { type: 'open' };
  }
  if (/^(?:play |start )?(?:neon )?(?:cyber ?synth|synthwave|cyberpunk music)(?: podu)?$/i.test(t)) {
    return { type: 'ambient', channel: 'synthwave' };
  }
  if (/^(?:play |start )?(?:deep )?(?:space|focus|study) (?:music|ambient|sound)|^(?:focus|study) music podu$/i.test(t)) {
    return { type: 'ambient', channel: 'deepfocus' };
  }
  if (/^(?:play |start )?(?:lo-?fi|rain|midnight rain)(?: music| sound| beats)?$|^(?:lofi|rain|mazhai)(?: sound| music| beats)? podu$/i.test(t)) {
    return { type: 'ambient', channel: 'lofi_rain' };
  }
  if (/^(?:play |start )?(?:stark|iron ?man|reactor|hud) (?:pulse|music|sound|beats)$/i.test(t)) {
    return { type: 'ambient', channel: 'stark_pulse' };
  }
  return null;
}

type Listener = (snap: MediaSnapshot) => void;

class UltronMediaEngine {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private lowFilter: BiquadFilterNode | null = null;
  private midFilter: BiquadFilterNode | null = null;
  private highFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;

  private ambientStopper: (() => void) | null = null;
  private listeners = new Set<Listener>();

  private state: MediaSnapshot = {
    mode: 'idle',
    playing: false,
    tracks: [],
    index: -1,
    ambientId: null,
    currentTime: 0,
    duration: 0,
    volume: 0.85,
    rate: 1,
    shuffle: false,
    repeat: 'all',
    eq: 'cyber',
    error: '',
  };

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.snapshot());
    return () => this.listeners.delete(fn);
  }

  snapshot(): MediaSnapshot {
    return { ...this.state, tracks: [...this.state.tracks] };
  }

  private emit() {
    const snap = this.snapshot();
    for (const fn of this.listeners) fn(snap);
  }

  private ensureAudioGraph() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.lowFilter = this.ctx.createBiquadFilter();
        this.lowFilter.type = 'lowshelf';
        this.lowFilter.frequency.value = 110;

        this.midFilter = this.ctx.createBiquadFilter();
        this.midFilter.type = 'peaking';
        this.midFilter.frequency.value = 1200;
        this.midFilter.Q.value = 1.0;

        this.highFilter = this.ctx.createBiquadFilter();
        this.highFilter.type = 'highshelf';
        this.highFilter.frequency.value = 6500;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.state.volume;

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 128;
        this.analyser.smoothingTimeConstant = 0.78;
        this.freqBuf = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

        this.lowFilter.connect(this.midFilter);
        this.midFilter.connect(this.highFilter);
        this.highFilter.connect(this.masterGain);
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.applyEqToGraph();
      }
    }
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => undefined);

    if (!this.audio && typeof Audio !== 'undefined') {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'metadata';
      el.playbackRate = this.state.rate;
      el.addEventListener('timeupdate', () => {
        this.state.currentTime = el.currentTime || 0;
        this.state.duration = Number.isFinite(el.duration) ? el.duration : 0;
        this.emit();
      });
      el.addEventListener('loadedmetadata', () => {
        this.state.duration = Number.isFinite(el.duration) ? el.duration : 0;
        this.emit();
      });
      el.addEventListener('play', () => {
        this.state.playing = true;
        this.state.error = '';
        this.emit();
      });
      el.addEventListener('pause', () => {
        if (this.state.mode === 'track') {
          this.state.playing = false;
          this.emit();
        }
      });
      el.addEventListener('ended', () => this.onTrackEnded());
      el.addEventListener('error', () => {
        this.state.playing = false;
        this.state.error = 'Could not play this audio source.';
        this.emit();
      });
      this.audio = el;
      if (this.ctx && this.lowFilter && !this.sourceNode) {
        try {
          this.sourceNode = this.ctx.createMediaElementSource(el);
          this.sourceNode.connect(this.lowFilter);
        } catch {
          // fallback if CORS prevents MediaElementSource capture
        }
      }
    }
  }

  private applyEqToGraph() {
    const p = EQ_PRESETS[this.state.eq];
    if (this.lowFilter) this.lowFilter.gain.value = p.low;
    if (this.midFilter) this.midFilter.gain.value = p.mid;
    if (this.highFilter) this.highFilter.gain.value = p.high;
  }

  private stopAmbientInternal() {
    if (this.ambientStopper) {
      this.ambientStopper();
      this.ambientStopper = null;
    }
  }

  /** Add local audio files picked from Android storage and start playing if idle. */
  addLocalFiles(files: FileList | File[]) {
    const arr = Array.from(files);
    if (!arr.length) return;
    const added: MediaTrack[] = arr.map((f, i) => ({
      id: `loc-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTrackName(f.name),
      artist: 'On this phone',
      url: URL.createObjectURL(f),
      kind: 'local',
    }));
    const startIdx = this.state.tracks.length;
    this.state.tracks = [...this.state.tracks, ...added];
    this.state.error = '';
    if (this.state.mode !== 'track' || !this.state.playing) {
      this.playTrack(startIdx);
    } else {
      this.emit();
    }
  }

  /** Add and play a direct audio stream URL (e.g. MP3 / radio URL). */
  addStreamUrl(rawUrl: string, label?: string): boolean {
    const url = rawUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      this.state.error = 'Enter a valid http:// or https:// audio stream URL.';
      this.emit();
      return false;
    }
    const fallbackTitle = url.split('/').pop()?.split('?')[0] || 'Live Stream';
    const track: MediaTrack = {
      id: `str-${Date.now()}`,
      title: (label?.trim() || cleanTrackName(decodeURIComponent(fallbackTitle))).slice(0, 48),
      artist: 'Live Audio Stream',
      url,
      kind: 'stream',
    };
    const idx = this.state.tracks.length;
    this.state.tracks = [...this.state.tracks, track];
    this.playTrack(idx);
    return true;
  }

  removeTrack(id: string) {
    const idx = this.state.tracks.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const removed = this.state.tracks[idx];
    if (removed.kind === 'local') URL.revokeObjectURL(removed.url);
    const wasCurrent = this.state.mode === 'track' && this.state.index === idx;
    this.state.tracks = this.state.tracks.filter((t) => t.id !== id);
    if (!this.state.tracks.length) {
      if (this.state.mode === 'track') this.stop();
      else this.emit();
      return;
    }
    if (wasCurrent) {
      this.playTrack(Math.min(idx, this.state.tracks.length - 1));
    } else {
      if (this.state.index > idx) this.state.index -= 1;
      this.emit();
    }
  }

  playTrack(index: number) {
    if (index < 0 || index >= this.state.tracks.length) return;
    this.ensureAudioGraph();
    this.stopAmbientInternal();
    this.state.mode = 'track';
    this.state.ambientId = null;
    this.state.index = index;
    this.state.error = '';
    const track = this.state.tracks[index];
    if (this.audio) {
      this.audio.src = track.url;
      this.audio.playbackRate = this.state.rate;
      this.audio.volume = this.sourceNode ? 1 : this.state.volume;
      void this.audio.play().catch(() => {
        this.state.playing = false;
        this.state.error = 'Tap Play to start audio.';
        this.emit();
      });
    }
    this.emit();
  }

  /** Play one of the 4 zero-buffer offline procedural futuristic soundscapes. */
  playAmbient(channelId: AmbientChannelId) {
    this.ensureAudioGraph();
    if (this.audio && !this.audio.paused) this.audio.pause();
    this.stopAmbientInternal();

    this.state.mode = 'ambient';
    this.state.ambientId = channelId;
    this.state.playing = true;
    this.state.currentTime = 0;
    this.state.duration = 0;
    this.state.error = '';

    if (this.ctx && this.lowFilter) {
      this.ambientStopper = startProceduralAmbient(this.ctx, this.lowFilter, channelId);
    }
    this.emit();
  }

  togglePlayPause() {
    if (this.state.mode === 'ambient' && this.state.ambientId) {
      if (this.state.playing) {
        this.stopAmbientInternal();
        this.state.playing = false;
        this.emit();
      } else {
        this.playAmbient(this.state.ambientId);
      }
      return;
    }
    if (this.state.mode === 'track' && this.audio) {
      this.ensureAudioGraph();
      if (this.audio.paused) void this.audio.play().catch(() => undefined);
      else this.audio.pause();
      return;
    }
    if (this.state.tracks.length) {
      this.playTrack(Math.max(0, this.state.index));
    } else {
      this.playAmbient('synthwave');
    }
  }

  stop() {
    this.stopAmbientInternal();
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    this.state.playing = false;
    this.state.mode = 'idle';
    this.state.ambientId = null;
    this.state.currentTime = 0;
    this.emit();
  }

  next() {
    if (this.state.mode === 'ambient' && this.state.ambientId) {
      const idx = AMBIENT_CHANNELS.findIndex((c) => c.id === this.state.ambientId);
      this.playAmbient(AMBIENT_CHANNELS[(idx + 1) % AMBIENT_CHANNELS.length].id);
      return;
    }
    if (!this.state.tracks.length) return;
    const n = this.state.tracks.length;
    const nextIdx = this.state.shuffle && n > 1
      ? (this.state.index + 1 + Math.floor(Math.random() * (n - 1))) % n
      : (this.state.index + 1) % n;
    this.playTrack(nextIdx);
  }

  prev() {
    if (this.state.mode === 'ambient' && this.state.ambientId) {
      const idx = AMBIENT_CHANNELS.findIndex((c) => c.id === this.state.ambientId);
      this.playAmbient(AMBIENT_CHANNELS[(idx - 1 + AMBIENT_CHANNELS.length) % AMBIENT_CHANNELS.length].id);
      return;
    }
    if (!this.state.tracks.length) return;
    if (this.audio && this.audio.currentTime > 3) {
      this.audio.currentTime = 0;
      return;
    }
    const n = this.state.tracks.length;
    this.playTrack((this.state.index - 1 + n) % n);
  }

  private onTrackEnded() {
    if (this.state.repeat === 'one' && this.audio) {
      this.audio.currentTime = 0;
      void this.audio.play().catch(() => undefined);
      return;
    }
    if (this.state.repeat === 'all' || this.state.shuffle || this.state.index + 1 < this.state.tracks.length) {
      this.next();
    } else {
      this.state.playing = false;
      this.emit();
    }
  }

  seek(seconds: number) {
    if (!this.audio || !Number.isFinite(seconds)) return;
    this.audio.currentTime = Math.max(0, Math.min(seconds, this.state.duration || seconds));
    this.state.currentTime = this.audio.currentTime;
    this.emit();
  }

  setVolume(v: number) {
    const clamped = Math.max(0, Math.min(1, v));
    this.state.volume = clamped;
    if (this.masterGain) this.masterGain.gain.value = clamped;
    if (this.audio && !this.sourceNode) this.audio.volume = clamped;
    this.emit();
  }

  setRate(r: number) {
    this.state.rate = r;
    if (this.audio) this.audio.playbackRate = r;
    this.emit();
  }

  toggleShuffle() {
    this.state.shuffle = !this.state.shuffle;
    this.emit();
  }

  cycleRepeat() {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    this.state.repeat = order[(order.indexOf(this.state.repeat) + 1) % order.length];
    this.emit();
  }

  setEq(preset: EqPresetId) {
    this.state.eq = preset;
    this.applyEqToGraph();
    this.emit();
  }

  /** Read 32 normalized FFT frequency bars (0..1) for the futuristic spectrum visualizer. */
  sampleSpectrum(bars = 32): number[] {
    if (this.analyser && this.freqBuf && this.state.playing) {
      this.analyser.getByteFrequencyData(this.freqBuf);
      const out = new Array<number>(bars);
      const step = Math.max(1, Math.floor(this.freqBuf.length / bars));
      let sum = 0;
      for (let i = 0; i < bars; i++) {
        const val = this.freqBuf[Math.min(i * step, this.freqBuf.length - 1)] / 255;
        out[i] = val;
        sum += val;
      }
      if (sum > 0.05) return out;
    }
    // Smooth fallback spectrum if stream is CORS-opaque or system music is active
    const t = performance.now() / 1000;
    return Array.from({ length: bars }, (_, i) => {
      if (!this.state.playing) return 0.08;
      const wave = Math.sin(t * 5.2 + i * 0.42) * 0.32 + Math.cos(t * 8.4 - i * 0.25) * 0.22;
      return Math.max(0.1, Math.min(1, 0.42 + wave));
    });
  }
}

/**
 * Procedural Web Audio sci-fi soundscape synthesizer (100% offline, zero external URLs).
 */
function startProceduralAmbient(ctx: AudioContext, dest: AudioNode, id: AmbientChannelId): () => void {
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0.001, ctx.currentTime);
  bus.gain.exponentialRampToValueAtTime(0.24, ctx.currentTime + 0.8);
  bus.connect(dest);

  const stops: (() => void)[] = [];
  const timers: ReturnType<typeof setInterval>[] = [];

  if (id === 'deepfocus') {
    // Rich orbital fifths harmonic drone with slow breathing filter
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.connect(bus);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    stops.push(() => { try { lfo.stop(); } catch { /* noop */ } });

    for (const [freq, type, gainVal] of [
      [110, 'sine', 0.35],
      [164.81, 'triangle', 0.22],
      [220, 'sine', 0.18],
      [329.63, 'sine', 0.1],
    ] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.value = gainVal;
      o.connect(g);
      g.connect(filter);
      o.start();
      stops.push(() => { try { o.stop(); } catch { /* noop */ } });
    }
  } else if (id === 'lofi_rain') {
    // Filtered pink-ish rain noise + warm Rhodes chord shimmer every 3.2s
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.02) * 0.45;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.value = 950;
    nFilter.Q.value = 0.7;
    const nGain = ctx.createGain();
    nGain.gain.value = 0.35;
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(bus);
    noise.start();
    stops.push(() => { try { noise.stop(); } catch { /* noop */ } });

    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ];
    let step = 0;
    const playChord = () => {
      const now = ctx.currentTime;
      for (const f of chords[step % chords.length]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
        o.connect(g);
        g.connect(bus);
        o.start(now);
        o.stop(now + 3.05);
      }
      step++;
    };
    playChord();
    timers.push(setInterval(playChord, 3150));
  } else {
    // synthwave or stark_pulse: rhythmic futuristic neon arpeggio + sub pulse
    const isStark = id === 'stark_pulse';
    const notes = isStark
      ? [110, 164.81, 220, 261.63, 220, 164.81, 329.63, 220]
      : [130.81, 164.81, 196.0, 246.94, 261.63, 196.0, 164.81, 220.0];
    const intervalMs = isStark ? 255 : 288;
    let idx = 0;

    // Warm sub-bass pad
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.value = isStark ? 55 : 65.41;
    subG.gain.value = 0.3;
    sub.connect(subG);
    subG.connect(bus);
    sub.start();
    stops.push(() => { try { sub.stop(); } catch { /* noop */ } });

    const pulse = () => {
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = isStark ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(notes[idx % notes.length], now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(isStark ? 1400 : 1800, now);
      flt.frequency.exponentialRampToValueAtTime(340, now + 0.22);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      o.connect(flt);
      flt.connect(g);
      g.connect(bus);
      o.start(now);
      o.stop(now + 0.25);
      idx++;
    };
    pulse();
    timers.push(setInterval(pulse, intervalMs));
  }

  return () => {
    for (const idT of timers) clearInterval(idT);
    for (const s of stops) s();
    try {
      bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
      setTimeout(() => { try { bus.disconnect(); } catch { /* noop */ } }, 180);
    } catch {
      /* noop */
    }
  };
}

export const ultronMedia = new UltronMediaEngine();
