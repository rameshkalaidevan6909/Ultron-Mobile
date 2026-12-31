/**
 * What changed in each version of the phone app, newest first. It ships inside the app, so
 * "What's new" works without internet. A test fails when the app's version has no notes here.
 */
export type Notes = { version: string; items: [title: string, text: string][] };

export const NOTES: Notes[] = [
  {
    version: '1.6.7',
    items: [
      ['Instant Ultron Wake-Up (English, Tanglish and Tamil)', 'Upgraded wake-word recognition across 5 Android speech hypotheses so Ultron wakes cleanly on "Ultron", "Hey Ultron", "அல்ட்ரான்", and common phonetic STT variants like "ultra" or "altron", with an instant local chime and reply ("Yes?" / "சொல்லுங்க") instead of waiting on the cloud AI.'],
      ['Always-Ready Hands-Free Auto-Listen and Recovery', 'Fixed Android not auto-starting or resuming the mic when Wake Word or Hands-Free is ON: Ultron now auto-arms on launch and when returning from other apps, recovers automatically from transient SpeechRecognizer blips, pulses on live partial captions, and shows a live 30-second follow-up countdown.'],
    ],
  },
  {
    version: '1.6.6',
    items: [
      ['Unstoppable Auto-Pilot Auto-Handoff', 'When Auto-Pilot is ON, Ultron will NEVER reply "I cannot open apps or tap on your device" — broad imperative action detection plus an automatic AI [pilot] handoff immediately launches Auto-Pilot on the phone, with fast model fallback when heavy models are busy.'],
      ['Pure Ultron Identity (Jarvis Removed)', 'Removed the Jarvis persona and accidental persona-switch buttons/taps so Ultron Mobile always stays 100 percent Ultron.'],
    ],
  },
  {
    version: '1.6.5',
    items: [
      ['Auto-Pilot Engine Overhaul (Tamil, Tanglish and English)', 'Upgraded PilotService with AppMatcher app resolution, Tamil and Tanglish step-0 instant app launch, longer screen-load patience, markdown bullet parsing, and expanded AI cloud support (Google Gemini, NVIDIA, OpenRouter, Groq, DeepSeek, Mistral, OpenAI, Claude).'],
      ['Instant Zero-Key App Actions, Contact Calling and Contact WhatsApp', 'Everyday commands ("Amma ku call pannu", "Amma ku WhatsApp la hi anuppu", "YouTube la Leo trailer podu", "Play Store la BGMI download pannu", "Amazon/Swiggy/Chrome search", "WiFi/Bluetooth on pannu") now execute instantly via native Android intents even before adding a cloud AI key.'],
      ['Auto-Pilot Readiness Hub', 'Auto-Pilot Deck now shows live Accessibility status, AI Brain Key readiness with 1-tap Add Free AI Key setup, and a 1-tap All Permissions shortcut.'],
    ],
  },
  {
    version: '1.6.4',
    items: [
      ['Fixed All Access, Speed HUD and Pro Controls Not Responding', 'Registered all 26 UltronPro native commands and live event listeners in the Tauri 2 capability manifest (build.rs) so Grant All Permissions, every Android System Switch deep link, Lock-Screen Bike Speedometer HUD, Ultron Cinema Media Scanner, Online Video Search, Auto-VPN Shield, and live voice captions all respond immediately on tap.'],
    ],
  },
  {
    version: '1.6.3',
    items: [
      ['Smart Offline App Launcher (Tamil, Tanglish and English)', 'Fixed "Open <app>" commands not opening apps: added 35+ Tamil/Tanglish/English app aliases (WhatsApp, YouTube, Instagram, Play Store, GPay, PhonePe, My Files, Maps, Camera, etc.), space-insensitive and typo-tolerant matching, natural Tamil/Tanglish open phrases, and Accessibility launch fallback.'],
      ['True Lock-Screen Bike Speedometer and Tachometer Guardian', 'Added a dedicated BikeLockScreenService that automatically displays the full-screen Speedometer and RPM cockpit over the Android Lock Screen when locking or waking the phone, plus a live Lock-Screen notification card and an Auto-Show on Lock Screen toggle in Bike HUD and Access Hub.'],
      ['Side Rail and HUD Disable Options', 'Added dedicated switches in Settings -> Look and theme -> Pro HUD Studio to disable Side / Edge HUD Rail, Quick Actions Rail, and Top Status Pill, plus a 1-tap shortcut in Pro Mobile and Security to disable the Floating Mini-Orb or Android Side Accessibility Shortcut.'],
      ['Accessibility Floating Button and Floating Orb Tap Fix', 'Wired Android Accessibility floating shortcut button (flagRequestAccessibilityButton + AccessibilityButtonCallback) directly to open Ultron Mobile with auto-listen, and cleaned up conflicting launch flags in FloatingOrbService.'],
    ],
  },
  {
    version: '1.6.2',
    items: [
      ['Floating Mini-Orb Foreground Service Fix', 'Upgraded Floating Mini-Orb to a true Android Foreground Service with REORDER_TASKS permission, Accessibility PilotService instant launch bridge, active FGS BAL exemption, and a native Floating Quick-Menu fallback so tapping the floating icon always opens reliably on Samsung One UI and Android 14 to 16.'],
    ],
  },
  {
    version: '1.6.1',
    items: [
      ['1-Tap Master Access Hub', 'New Access tab and All Access quick button check all 12 Android permissions live, request Mic, Camera, GPS Location, Videos, Audio, Contacts, Calls, and Notifications in one batch, and provide 1-tap guided deep links to Accessibility, Floating Orb Overlay, Unrestricted Battery, OTA Install, Media Sync, and Default Assistant.'],
    ],
  },
  {
    version: '1.6.0',
    items: [
      ['Voice Recognition and Auto-Pilot Mic Fix', 'Fixed microphone not hearing speech on Samsung and Android 14 to 16 devices: prefers Google Speech Services, captures live partial speech words on screen so nothing is lost, auto-falls back unsupported languages, removes offline delay, and automatically starts listening when Auto-Pilot mode is turned on.'],
      ['Bike Petrol and Mileage Tracker', 'New Bike tab tracks exact petrol litres filled, rupees spent, price per litre, odometer reading, real-world km/L mileage, cost per km, and monthly history — with Tamil, Tanglish, and English voice logging.'],
      ['Lock-Screen Bike Speedometer and Tachometer HUD', 'Full-screen OLED Speedometer (live GPS km/h) and dual-arc Tachometer (RPM + redline shift flash + Gear indicator + Trip km + Max speed + Demo sweep) that renders right over your Android Lock Screen while riding.'],
    ],
  },
  {
    version: '1.5.0',
    items: [
      ['Ultron Cinema Video and Audio Player', 'Full-screen futuristic media player for all phone videos and audio with swipe Brightness (left), 200 percent Volume Boost (right), swipe Seek, double-tap 10s skip, Lock screen, Aspect Ratios, 0.25x to 3x Speed, SRT and VTT Subtitles, A-B Loop, Sleep Timer, Snapshot, Landscape Rotation, and native Picture-in-Picture.'],
      ['Search and Play Any Video (Local and Online)', 'Ask Ultron in Tamil, Tanglish, or English to search or play any video. Ultron scans your phone video folders first via zero-RAM HTTP streaming, and searches online videos with thumbnails, Up Next queue, and instant in-app Cinema playback.'],
      ['10-Band Pro Graphic Equalizer and Streams', 'Full 10-band graphic equalizer (60Hz to 16kHz) with 10 presets plus direct MP4, HLS (.m3u8), M3U playlist, and YouTube URL streaming.'],
      ['Auto-VPN Privacy Shield', 'Live Android VPN status monitor, automatic no-cookie privacy streaming shield, 1-tap connect to installed VPN apps (Cloudflare 1.1.1.1 WARP, Proton VPN, WireGuard), and direct Android Always-On VPN settings shortcut.'],
    ],
  },
  {
    version: '1.4.0',
    items: [
      ['Autonomous Auto-Pilot Command Center', 'New Pilot tab with Auto-Pilot auto-routing for multi-step phone commands (YouTube, WhatsApp, Chrome, Amazon, Swiggy), 6 one-tap missions, taught offline macros, and instant Emergency STOP.'],
      ['Self-Upgrade OTA and Feature Gatherer', 'Ultron Mobile now checks your Ultron-Mobile GitHub releases for 1-tap in-app OTA APK upgrades, gathers latest upstream OpenUltron commits live, and drafts AI code upgrade specs with 1-tap GitHub queueing.'],
      ['Floating Mini-Orb Android 15 and 16 Fix', 'Fixed Floating Mini-Orb tap-to-open across Android 14, 15, and 16 using multi-stage bring-to-front, direct visible-overlay launch, and dual-opt-in PendingIntent BAL handling.'],
    ],
  },
  {
    version: '1.3.1',
    items: [
      ['Floating Mini-Orb Tap Fix', 'Fixed tapping the Floating Mini-Orb not opening Ultron on Android 14+ devices using PendingIntent background launch, smoother touch-slop detection, and tactile press bounce feedback.'],
    ],
  },
  {
    version: '1.3.0',
    items: [
      ['Futuristic Holographic Media Player', 'Rotating neon Holo-Disc with a real-time 40-band radial FFT audio spectrum visualizer synced to every theme color.'],
      ['Phone Music Queue and 3-Band Equalizer', 'Play MP3, M4A, WAV, FLAC, or stream URLs directly on your phone with plasma seek bar, speed control, shuffle, repeat, and 5 Web Audio EQ presets (Flat, Bass+, Cyber 3D, Vocal, Night).'],
      ['Offline Cyber Synth Soundscapes', '4 zero-buffer procedural futuristic audio channels (Neon Synthwave, Deep Space Focus, Midnight Rain Lo-Fi, Stark Lab Reactor) that work 100 percent offline.'],
      ['Universal Android System Media Sync', 'Control Spotify, YouTube Music, YouTube, and phone volume from inside Ultron, with optional Notification Access for live track titles and album covers plus a floating Mini-Player bar.'],
    ],
  },
  {
    version: '1.2.0',
    items: [
      ['Live Circular Voice Waveform Ring', 'Neon radial equalizer bars dance around the orb in real time as you speak or listen, synced to every theme color.'],
      ['Dynamic Island Live Status Pill', 'Morphing top status pill displays live listening bars, thinking progress, speaking wave, Pilot/Vision badge, and swipe gesture toasts.'],
      ['Tactical HUD Telemetry Corners', 'Toggleable Iron-Man style corner brackets with live clock, battery power, active persona, core FPS, and AI latency telemetry.'],
      ['One-Hand Orb Swipe Gestures', 'Swipe on the orb for instant shortcuts: Up for Chat and Memory, Left for Camera Vision, Right to switch Persona, Down for Morning Brief.'],
      ['Holographic Rich Answer Cards', 'Long replies, lists, tables, and code blocks render inside frosted glass cards with 1-tap Copy Code, Read Aloud, and Share actions.'],
      ['3 New Visual Cores and Ambient Backgrounds', 'Choose from Arc Reactor Ring, Liquid Mercury, Cyber Matrix, Neural Orb, Web Orb, or Humanoid — plus Aurora Glow, Deep Starfield, Cyber Horizon, or Pure OLED Black backgrounds.'],
    ],
  },
  {
    version: '1.1.0',
    items: [
      ['Default Android Assistant and Quick Settings Tile', 'Set Ultron Mobile as your phone Digital Assistant and add the Ask Ultron Quick Settings tile to talk from anywhere.'],
      ['Floating Mini-Orb Overlay', 'Draggable glowing Ultron chat-head over other apps with magnetic edge snap — tap to speak, long-press to close.'],
      ['5 AI Personas', 'Switch between Ultron Classic, Jarvis Butler, Tamil Nanban, Pro Coder, or your own Custom Persona in 1 tap.'],
      ['Share to Ultron and Home Widget', 'Share links, text, or images from any app to summarize, translate to Tamil, or analyze — plus a glowing dark Home Screen Widget.'],
      ['Memory Vault and Morning Brief', 'View, search, add, and delete memories in the new Memory tab, and tap Brief for a spoken weather, news, and battery rundown.'],
      ['Biometric App Lock and Pro HUD Studio', 'Protect Ultron with Fingerprint, Face, or PIN lock, tune Orb and Text sizes, toggle sci-fi Sound FX, and use offline WhatsApp, Maps, brightness, and silent mode commands.'],
    ],
  },
  {
    version: '1.0.9',
    items: [
      ['Redesigned Ultron app icon', 'Brand-new futuristic titanium and crimson neural-core launcher icon with full Android Adaptive Icon support across all shapes.'],
    ],
  },
  {
    version: '1.0.8',
    items: [
      ['16 full HUD themes', 'Pick from Ultron Red, Iron Arc, Neon Cyber, Jarvis Gold, Matrix Emerald, Quantum Violet, Cyber Magenta, Solar Flare, Arctic Ice, Toxic Venom, Royal Sapphire, Rose Gold, Aurora Teal, Obsidian Mono, AMOLED Pitch and more. Tap the palette icon at the top to switch anytime.'],
      ['8 stylish fonts', 'Switch between Geist Modern, Orbitron Sci-Fi, Rajdhani Tactical, Space Grotesk, Syne Display, JetBrains Mono, Playfair Royal, and crisp Noto Tamil — all bundled offline.'],
      ['Advanced mobile optimization', 'Adaptive WebGL GPU particle scaling, Balanced / Ultra 60fps / Battery Saver modes, zero background battery drain when minimized, and faster UI updates.'],
      ['Tamil and Tanglish voice + offline commands', 'Speak or type in தமிழ் or Tanglish for AI replies and offline quick controls (torch, battery, volume, media, apps, alarms and timers).'],
    ],
  },
  {
    version: '1.0.7',
    items: [
      ['Routines', 'One phrase does several things. Say “When I say movie time, volume 40 and open Netflix”. Then just say “Movie time”.'],
      ['Teach Ultron a task', 'Say “Let me teach you to …” and do it once in any app. Ultron repeats it when you ask, without an AI. It asks before it sends, buys or deletes, and never learns passwords.'],
      ['Pilot with only a Google key', 'When Google’s first AI is overloaded, Pilot asks a second one.'],
      ['Clearer errors', 'Pilot says which error stopped it.'],
      ['Fixed', 'Ultron no longer reads its own rules out loud.'],
    ],
  },
  {
    version: '1.0.6',
    items: [
      ['Updates from inside the app', 'Ultron tells you when a new version is out and installs it when you say so. Look yourself in Settings, About and help.'],
      ['New Settings', 'Every topic has its own page. Your AI keys are under AI and keys.'],
      ['The voice you choose', 'Male or female now also applies when Ultron speaks with your phone’s own voices.'],
      ['Your language', 'Ultron answers in the language you speak, English or Hindi.'],
      ['Your own look', 'The neural orb is the default. Choose another in Settings, Look and theme, or say “humanoid mode” and “orb mode”.'],
      ['A quicker Pilot', 'It opens the app you name at once and no longer waits for a busy AI at every step. It also swipes through video feeds and does every part of a longer request.'],
      ['Fixed', 'The humanoid no longer stays black on phones short of memory, and the chat never claims it took a picture or sent a message.'],
    ],
  },
  {
    version: '1.0.4',
    items: [
      ['Pilot works inside apps', 'It taps, scrolls and writes, and asks before it posts, sends, buys or deletes.'],
      ['Answers without your PC', 'Weather, news and web search.'],
      ['Memory', 'Say “Remember that I park on level 3”. Later ask “Where did I park?”'],
      ['Timers, alarms and reminders', 'They also work when your clock app only takes alarms.'],
    ],
  },
  {
    version: '1.0.3',
    items: [['Instant commands', 'Alarms, timers, music, volume, flashlight, calls and opening apps, without an AI key.']],
  },
  {
    version: '1.0.2',
    items: [
      ['Pilot', 'Tap the crosshair and say what to do. Ultron taps and types for you.'],
      ['Safer keys', 'Your AI keys are encrypted on the phone.'],
    ],
  },
  {
    version: '1.0.1',
    items: [['Ultron on your phone', 'Talk, type or show it something with the camera. On its own, or linked to your PC.']],
  },
];

const SEEN = 'ultron.notes.seen';

/** The notes to show once after an update. A first install has nothing to compare, so it gets none. */
export function unseenNotes(version: string): Notes | null {
  const mine = version.split('-')[0];
  if (!mine || localStorage.getItem(SEEN) === mine) return null;
  const usedBefore = localStorage.getItem(SEEN) || localStorage.getItem('ultron.setup') || localStorage.getItem('ultron.settings');
  const notes = NOTES.find((n) => n.version === mine);
  if (usedBefore && notes) return notes;
  notesSeen(mine);
  return null;
}
export const notesSeen = (version: string) => localStorage.setItem(SEEN, version.split('-')[0]);
