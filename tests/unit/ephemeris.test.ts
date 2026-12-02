import { describe, it, expect } from 'vitest';
import {
  computeVisibleObjects,
  getMoonPhaseNameRu,
  resolveCityCoordinates,
  resolveEphemerisFromExif,
} from '@/lib/ephemeris';

describe('ephemeris & astronomy-engine', () => {
  describe('resolveCityCoordinates', () => {
    it('resolves Russian and English city names case-insensitively', () => {
      expect(resolveCityCoordinates('Moscow')).toEqual({
        latitude: 55.7558,
        longitude: 37.6173,
        displayName: 'Москва',
      });
      expect(resolveCityCoordinates('  москва  ')).toEqual({
        latitude: 55.7558,
        longitude: 37.6173,
        displayName: 'Москва',
      });
      expect(resolveCityCoordinates('Питер')).toMatchObject({
        displayName: 'Санкт-Петербург',
      });
      expect(resolveCityCoordinates('New York')).toMatchObject({
        displayName: 'Нью-Йорк',
      });
    });

    it('returns null for unknown or empty city names', () => {
      expect(resolveCityCoordinates('')).toBeNull();
      expect(resolveCityCoordinates('   ')).toBeNull();
      expect(resolveCityCoordinates('Atlantis')).toBeNull();
    });
  });

  describe('getMoonPhaseNameRu', () => {
    it('maps ecliptic phase angles (0..360) to Russian phase names', () => {
      expect(getMoonPhaseNameRu(0)).toBe('Новолуние');
      expect(getMoonPhaseNameRu(350)).toBe('Новолуние');
      expect(getMoonPhaseNameRu(45)).toBe('Растущий серп');
      expect(getMoonPhaseNameRu(90)).toBe('Первая четверть');
      expect(getMoonPhaseNameRu(135)).toBe('Растущая Луна');
      expect(getMoonPhaseNameRu(180)).toBe('Полнолуние');
      expect(getMoonPhaseNameRu(225)).toBe('Убывающая Луна');
      expect(getMoonPhaseNameRu(270)).toBe('Последняя четверть');
      expect(getMoonPhaseNameRu(315)).toBe('Убывающий серп');
      expect(getMoonPhaseNameRu(-180)).toBe('Полнолуние');
    });
  });

  describe('computeVisibleObjects', () => {
    it('computes Moon (phaseFraction, phaseNameRu) and visible planets above horizon in Moscow', () => {
      // 2025-01-13T21:00:00Z: Full Moon, Jupiter, Mars above Moscow horizon at night
      const fixedDate = new Date('2025-01-13T21:00:00Z');
      const objects = computeVisibleObjects(fixedDate, 55.7558, 37.6173);

      expect(objects.length).toBeGreaterThan(0);
      for (const obj of objects) {
        expect(obj.altitudeDeg).toBeGreaterThan(0);
        expect(obj.azimuthDeg).toBeGreaterThanOrEqual(0);
        expect(obj.azimuthDeg).toBeLessThanOrEqual(360);
        expect(typeof obj.magnitude).toBe('number');
      }

      const moon = objects.find((o) => o.type === 'moon');
      expect(moon).toBeDefined();
      expect(moon?.name).toBe('Moon');
      expect(moon?.nameRu).toBe('Луна');
      expect(moon?.phaseFraction).toBeGreaterThan(0.95);
      expect(moon?.phaseFraction).toBeLessThanOrEqual(1);
      expect(moon?.phaseNameRu).toBe('Полнолуние');

      const planets = objects.filter((o) => o.type === 'planet');
      expect(planets.length).toBeGreaterThan(0);
      expect(planets.some((p) => p.name === 'Jupiter' || p.name === 'Mars')).toBe(true);
      for (const p of planets) {
        expect(p.phaseFraction).toBeNull();
        expect(p.phaseNameRu).toBeNull();
      }
    });
  });

  describe('resolveEphemerisFromExif', () => {
    it('resolves cityName to coordinates when GPS is missing', () => {
      const res = resolveEphemerisFromExif({
        capturedAt: '2025-01-13T21:00:00Z',
        cityName: 'Moscow',
      });

      expect(res.resolvedLocation).toEqual({
        latitude: 55.7558,
        longitude: 37.6173,
        cityName: 'Москва',
      });
      expect(res.usedDate.toISOString()).toBe('2025-01-13T21:00:00.000Z');
      expect(res.ephemeris.length).toBeGreaterThan(0);
    });

    it('returns empty ephemeris when neither coordinates nor known city are provided', () => {
      const res = resolveEphemerisFromExif({
        capturedAt: '2025-01-13T21:00:00Z',
        cityName: 'UnknownCityXYZ',
      });

      expect(res.resolvedLocation).toBeNull();
      expect(res.ephemeris).toEqual([]);
    });
  });
});
