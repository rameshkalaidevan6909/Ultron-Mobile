/**
 * Ultron Mobile v1.5.1 — Bike Petrol & Mileage Tracker.
 * Stores every petrol refill (litres, ₹ amount, ₹/L rate, odometer km, station, full-tank flag)
 * locally on the phone, computes real-world mileage (km/L), cost/km, and monthly/total petrol usage,
 * and supports instant Tamil, Tanglish, and English voice logging & spoken summaries.
 */

export type FuelEntry = {
  id: string;
  ts: number; // epoch ms
  litres: number;
  amount: number; // ₹ total paid
  pricePerLitre: number; // ₹/L
  odometer?: number; // km reading
  fullTank?: boolean;
  station?: string;
  note?: string;
};

export type BikeFuelState = {
  bikeName: string;
  tankLitres: number;
  defaultPricePerLitre: number;
  entries: FuelEntry[];
};

const STORAGE_KEY = 'ultron.bike.fuel.v1';

export const DEFAULT_FUEL_STATE: BikeFuelState = {
  bikeName: 'My Bike',
  tankLitres: 12,
  defaultPricePerLitre: 102,
  entries: [],
};

export function loadFuelState(): BikeFuelState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FUEL_STATE, entries: [] };
    const parsed = JSON.parse(raw) as Partial<BikeFuelState>;
    return {
      bikeName: typeof parsed.bikeName === 'string' && parsed.bikeName.trim() ? parsed.bikeName : 'My Bike',
      tankLitres: typeof parsed.tankLitres === 'number' && parsed.tankLitres > 0 ? parsed.tankLitres : 12,
      defaultPricePerLitre:
        typeof parsed.defaultPricePerLitre === 'number' && parsed.defaultPricePerLitre > 10
          ? parsed.defaultPricePerLitre
          : 102,
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    };
  } catch {
    return { ...DEFAULT_FUEL_STATE, entries: [] };
  }
}

export function saveFuelState(state: BikeFuelState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore quota errors */
  }
}

export function addFuelEntry(input: {
  litres?: number;
  amount?: number;
  pricePerLitre?: number;
  odometer?: number;
  fullTank?: boolean;
  station?: string;
  note?: string;
  ts?: number;
}): { state: BikeFuelState; entry: FuelEntry } {
  const cur = loadFuelState();
  const rate =
    input.pricePerLitre && input.pricePerLitre > 0
      ? input.pricePerLitre
      : input.amount && input.litres && input.litres > 0
        ? Math.round((input.amount / input.litres) * 100) / 100
        : cur.defaultPricePerLitre;

  let litres = input.litres && input.litres > 0 ? input.litres : 0;
  let amount = input.amount && input.amount > 0 ? input.amount : 0;

  if (litres > 0 && amount <= 0) {
    amount = Math.round(litres * rate);
  } else if (amount > 0 && litres <= 0) {
    litres = Math.round((amount / rate) * 100) / 100;
  }

  const entry: FuelEntry = {
    id: `fuel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ts: input.ts ?? Date.now(),
    litres: Math.round(litres * 100) / 100,
    amount: Math.round(amount * 100) / 100,
    pricePerLitre: Math.round(rate * 100) / 100,
    odometer: input.odometer && input.odometer > 0 ? Math.round(input.odometer * 10) / 10 : undefined,
    fullTank: !!input.fullTank,
    station: input.station?.trim() || undefined,
    note: input.note?.trim() || undefined,
  };

  const next: BikeFuelState = {
    ...cur,
    defaultPricePerLitre: entry.pricePerLitre,
    entries: [entry, ...cur.entries].sort((a, b) => b.ts - a.ts),
  };
  saveFuelState(next);
  return { state: next, entry };
}

export function removeFuelEntry(id: string): BikeFuelState {
  const cur = loadFuelState();
  const next: BikeFuelState = { ...cur, entries: cur.entries.filter((e) => e.id !== id) };
  saveFuelState(next);
  return next;
}

export function updateBikeProfile(patch: Partial<Pick<BikeFuelState, 'bikeName' | 'tankLitres' | 'defaultPricePerLitre'>>): BikeFuelState {
  const cur = loadFuelState();
  const next: BikeFuelState = {
    ...cur,
    bikeName: patch.bikeName !== undefined ? patch.bikeName.trim() || 'My Bike' : cur.bikeName,
    tankLitres: patch.tankLitres && patch.tankLitres > 0 ? patch.tankLitres : cur.tankLitres,
    defaultPricePerLitre:
      patch.defaultPricePerLitre && patch.defaultPricePerLitre > 10 ? patch.defaultPricePerLitre : cur.defaultPricePerLitre,
  };
  saveFuelState(next);
  return next;
}

export type FuelStats = {
  totalLitres: number;
  totalAmount: number;
  monthLitres: number;
  monthAmount: number;
  fillCount: number;
  avgMileage: number | null; // km/L
  costPerKm: number | null; // ₹/km
  totalDistanceKm: number;
  lastOdometer: number | null;
};

export function computeFuelStats(entries: FuelEntry[], now = new Date()): FuelStats {
  const y = now.getFullYear();
  const m = now.getMonth();
  let totalLitres = 0;
  let totalAmount = 0;
  let monthLitres = 0;
  let monthAmount = 0;

  for (const e of entries) {
    totalLitres += e.litres;
    totalAmount += e.amount;
    const d = new Date(e.ts);
    if (d.getFullYear() === y && d.getMonth() === m) {
      monthLitres += e.litres;
      monthAmount += e.amount;
    }
  }

  // Compute mileage from chronologically sorted entries that include odometer readings
  const withOdo = entries
    .filter((e) => typeof e.odometer === 'number' && e.odometer > 0)
    .sort((a, b) => a.ts - b.ts);

  let totalDistanceKm = 0;
  let distanceLitres = 0;
  let distanceAmount = 0;
  if (withOdo.length >= 2) {
    const first = withOdo[0];
    const last = withOdo[withOdo.length - 1];
    const dist = (last.odometer ?? 0) - (first.odometer ?? 0);
    if (dist > 0) {
      totalDistanceKm = Math.round(dist * 10) / 10;
      for (let i = 1; i < withOdo.length; i++) {
        distanceLitres += withOdo[i].litres;
        distanceAmount += withOdo[i].amount;
      }
    }
  }

  const avgMileage = totalDistanceKm > 0 && distanceLitres > 0 ? Math.round((totalDistanceKm / distanceLitres) * 10) / 10 : null;
  const costPerKm = totalDistanceKm > 0 && distanceAmount > 0 ? Math.round((distanceAmount / totalDistanceKm) * 100) / 100 : null;

  return {
    totalLitres: Math.round(totalLitres * 100) / 100,
    totalAmount: Math.round(totalAmount),
    monthLitres: Math.round(monthLitres * 100) / 100,
    monthAmount: Math.round(monthAmount),
    fillCount: entries.length,
    avgMileage,
    costPerKm,
    totalDistanceKm,
    lastOdometer: withOdo.length ? withOdo[withOdo.length - 1].odometer ?? null : null,
  };
}

export function formatFuelSummarySpeech(state: BikeFuelState): string {
  const s = computeFuelStats(state.entries);
  if (!s.fillCount) {
    return `${state.bikeName}-க்கு இன்னும் petrol entry எதுவும் இல்ல. Fuel tab-ல add பண்ணுங்க அல்லது "petrol 500 rupees 5 litre" நு சொல்லுங்க.`;
  }
  const parts = [
    `${state.bikeName}: இந்த மாசம் ${s.monthLitres} litres petrol (₹${s.monthAmount}).`,
    `மொத்தம் ${s.fillCount} refills — ${s.totalLitres} litres, ₹${s.totalAmount}.`,
  ];
  if (s.avgMileage) parts.push(`Average mileage ${s.avgMileage} km/L (₹${s.costPerKm}/km).`);
  return parts.join(' ');
}

export type FuelVoiceIntent =
  | { type: 'open' }
  | { type: 'summary' }
  | { type: 'bikeHud' }
  | { type: 'log'; litres?: number; amount?: number; odometer?: number; fullTank?: boolean };

/**
 * Parse Tamil, Tanglish & English bike petrol & lock-screen speedometer commands:
 * - "bike mode on pannu" / "speedometer open pannu" / "tachometer podu" / "bike drive mode"
 * - "petrol 500 rupees adichen" / "bike la 4.5 litre petrol potten" / "filled 500 rs 4.9 litres odo 12500"
 * - "en bike petrol details kaattu" / "evlo litre petrol adichen" / "bike mileage evlo" / "fuel tracker open pannu"
 */
export function parseFuelIntent(raw: string): FuelVoiceIntent | null {
  const t = raw
    .trim()
    .toLowerCase()
    .replace(/^(?:hey |ok |okay )?(?:ultron[,\s]+)?/i, '')
    .replace(/[?!.,]+$/g, '')
    .trim();

  // Bike Drive Mode / Lock-Screen Speedometer & Tachometer HUD
  if (/(?:speedometer|tachometer|rpm\s*(?:meter|gauge|hud)|bike\s*(?:drive|hud|cockpit|dash|dashboard|mode)|ஸ்பீடோமீட்டர்|டேக்கோமீட்டர்|வேகமானி|பைக்\s*மோட்)/i.test(t)) {
    return { type: 'bikeHud' };
  }

  if (!/(?:petrol|fuel|mileage|பெட்ரோல்|மைலேஜ்)/i.test(t)) return null;

  // Open tracker
  if (/(?:fuel|petrol|bike)\s*(?:tracker|log|details|history)?\s*(?:open pannu|open|thira|show|kaattu|திற|காட்டு)$/i.test(t)) {
    return { type: 'open' };
  }

  // Extract litres, rupees, odometer if the user is logging a refill
  const litreMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:litres?|liters?|ltrs?|ltr|l\b|லிட்டர்)/i);
  const amountMatch =
    t.match(/(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupees?|rooba|ruba|ரூபாய்)/i) ||
    t.match(/(?:₹|rs\.?)\s*(\d+(?:\.\d+)?)(?!\s*(?:litres?|liters?|ltrs?|ltr|l\b|லிட்டர்))/i) ||
    t.match(/(?:petrol|பெட்ரோல்)\s+(\d{2,5})\b/i) ||
    t.match(/\b(\d{2,5})\s+(?:petrol|பெட்ரோல்)/i);
  const odoMatch = t.match(/(?:odo|odometer|km|reading|மீட்டர்)\s*[:=]?\s*(\d{2,7}(?:\.\d+)?)|(\d{3,7})\s*km\b/i);

  const litres = litreMatch ? Number(litreMatch[1]) : undefined;
  const amount = amountMatch ? Number(amountMatch[1]) : undefined;
  const odometer = odoMatch ? Number(odoMatch[1] ?? odoMatch[2]) : undefined;

  if ((litres && litres > 0) || (amount && amount > 0)) {
    return {
      type: 'log',
      litres: litres && litres > 0 && litres < 100 ? litres : undefined,
      amount: amount && amount > 0 && amount < 50000 ? amount : undefined,
      odometer: odometer && odometer > 0 ? odometer : undefined,
      fullTank: /full\s*tank|ஃபுல்\s*டேங்க்/i.test(t),
    };
  }

  // Otherwise user is asking for petrol / mileage summary
  if (/(?:evlo|evvalavu|how much|details|summary|report|total|history|mileage|expense|spend|எவ்ளோ|எவ்வளவு|விவரம்|கணக்கு)/i.test(t)) {
    return { type: 'summary' };
  }

  return null;
}
