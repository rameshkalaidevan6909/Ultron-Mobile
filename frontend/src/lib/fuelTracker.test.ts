import { describe, expect, it } from 'vitest';
import { computeFuelStats, parseFuelIntent } from './fuelTracker';

describe('fuelTracker', () => {
  it('computes monthly, total litres, cost, and real mileage from odometer readings', () => {
    const now = new Date('2026-12-28T10:00:00Z');
    const entries = [
      { id: '1', ts: new Date('2026-12-01T08:00:00Z').getTime(), litres: 5, amount: 510, pricePerLitre: 102, odometer: 10000 },
      { id: '2', ts: new Date('2026-12-15T08:00:00Z').getTime(), litres: 4, amount: 408, pricePerLitre: 102, odometer: 10200 },
    ];
    const stats = computeFuelStats(entries, now);
    expect(stats.totalLitres).toBe(9);
    expect(stats.totalAmount).toBe(918);
    expect(stats.monthLitres).toBe(9);
    expect(stats.totalDistanceKm).toBe(200);
    expect(stats.avgMileage).toBe(50);
    expect(stats.costPerKm).toBe(2.04);
  });

  it('parses Tamil, Tanglish & English petrol logging, summary, and lock-screen speedometer commands', () => {
    expect(parseFuelIntent('petrol 500 rupees 4.8 litre odo 12500')).toEqual({
      type: 'log',
      litres: 4.8,
      amount: 500,
      odometer: 12500,
      fullTank: false,
    });
    expect(parseFuelIntent('bike la 3 litre petrol potten full tank')).toEqual({
      type: 'log',
      litres: 3,
      amount: undefined,
      odometer: undefined,
      fullTank: true,
    });
    expect(parseFuelIntent('en bike petrol evlo aachu')).toEqual({ type: 'summary' });
    expect(parseFuelIntent('bike mode on pannu')).toEqual({ type: 'bikeHud' });
    expect(parseFuelIntent('speedometer open pannu')).toEqual({ type: 'bikeHud' });
    expect(parseFuelIntent('ஸ்பீடோமீட்டர் காட்டு')).toEqual({ type: 'bikeHud' });
    expect(parseFuelIntent('what is the weather')).toBeNull();
  });
});
