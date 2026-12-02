import * as Astronomy from 'astronomy-engine';
import type { EphemerisObject, ExifContext } from '@/lib/schemas';

export interface CityCoordinates {
  latitude: number;
  longitude: number;
  displayName: string;
}

const CITY_DICTIONARY: Record<string, CityCoordinates> = {
  // Russia & CIS
  moscow: { latitude: 55.7558, longitude: 37.6173, displayName: 'Москва' },
  москва: { latitude: 55.7558, longitude: 37.6173, displayName: 'Москва' },
  'saint petersburg': { latitude: 59.9343, longitude: 30.3351, displayName: 'Санкт-Петербург' },
  'st petersburg': { latitude: 59.9343, longitude: 30.3351, displayName: 'Санкт-Петербург' },
  'санкт-петербург': { latitude: 59.9343, longitude: 30.3351, displayName: 'Санкт-Петербург' },
  питер: { latitude: 59.9343, longitude: 30.3351, displayName: 'Санкт-Петербург' },
  novosibirsk: { latitude: 55.0084, longitude: 82.9357, displayName: 'Новосибирск' },
  новосибирск: { latitude: 55.0084, longitude: 82.9357, displayName: 'Новосибирск' },
  yekaterinburg: { latitude: 56.8389, longitude: 60.6057, displayName: 'Екатеринбург' },
  екатеринбург: { latitude: 56.8389, longitude: 60.6057, displayName: 'Екатеринбург' },
  kazan: { latitude: 55.7961, longitude: 49.1064, displayName: 'Казань' },
  казань: { latitude: 55.7961, longitude: 49.1064, displayName: 'Казань' },
  sochi: { latitude: 43.5855, longitude: 39.7231, displayName: 'Сочи' },
  сочи: { latitude: 43.5855, longitude: 39.7231, displayName: 'Сочи' },
  almaty: { latitude: 43.222, longitude: 76.8512, displayName: 'Алматы' },
  алматы: { latitude: 43.222, longitude: 76.8512, displayName: 'Алматы' },
  astana: { latitude: 51.1694, longitude: 71.4491, displayName: 'Астана' },
  астана: { latitude: 51.1694, longitude: 71.4491, displayName: 'Астана' },
  kyiv: { latitude: 50.4501, longitude: 30.5234, displayName: 'Киев' },
  kiev: { latitude: 50.4501, longitude: 30.5234, displayName: 'Киев' },
  киев: { latitude: 50.4501, longitude: 30.5234, displayName: 'Киев' },
  minsk: { latitude: 53.9006, longitude: 27.559, displayName: 'Минск' },
  минск: { latitude: 53.9006, longitude: 27.559, displayName: 'Минск' },
  tashkent: { latitude: 41.2995, longitude: 69.2401, displayName: 'Ташкент' },
  ташкент: { latitude: 41.2995, longitude: 69.2401, displayName: 'Ташкент' },
  tbilisi: { latitude: 41.7151, longitude: 44.8271, displayName: 'Тбилиси' },
  тбилиси: { latitude: 41.7151, longitude: 44.8271, displayName: 'Тбилиси' },
  yerevan: { latitude: 40.1792, longitude: 44.4991, displayName: 'Ереван' },
  ереван: { latitude: 40.1792, longitude: 44.4991, displayName: 'Ереван' },

  // Europe
  london: { latitude: 51.5074, longitude: -0.1278, displayName: 'Лондон' },
  лондон: { latitude: 51.5074, longitude: -0.1278, displayName: 'Лондон' },
  paris: { latitude: 48.8566, longitude: 2.3522, displayName: 'Париж' },
  париж: { latitude: 48.8566, longitude: 2.3522, displayName: 'Париж' },
  berlin: { latitude: 52.52, longitude: 13.405, displayName: 'Берлин' },
  берлин: { latitude: 52.52, longitude: 13.405, displayName: 'Берлин' },
  madrid: { latitude: 40.4168, longitude: -3.7038, displayName: 'Мадрид' },
  мадрид: { latitude: 40.4168, longitude: -3.7038, displayName: 'Мадрид' },
  rome: { latitude: 41.9028, longitude: 12.4964, displayName: 'Рим' },
  рим: { latitude: 41.9028, longitude: 12.4964, displayName: 'Рим' },
  amsterdam: { latitude: 52.3676, longitude: 4.9041, displayName: 'Амстердам' },
  амстердам: { latitude: 52.3676, longitude: 4.9041, displayName: 'Амстердам' },
  prague: { latitude: 50.0755, longitude: 14.4378, displayName: 'Прага' },
  прага: { latitude: 50.0755, longitude: 14.4378, displayName: 'Прага' },
  istanbul: { latitude: 41.0082, longitude: 28.9784, displayName: 'Стамбул' },
  стамбул: { latitude: 41.0082, longitude: 28.9784, displayName: 'Стамбул' },

  // Americas & Asia-Pacific
  'new york': { latitude: 40.7128, longitude: -74.006, displayName: 'Нью-Йорк' },
  'нью-йорк': { latitude: 40.7128, longitude: -74.006, displayName: 'Нью-Йорк' },
  'los angeles': { latitude: 34.0522, longitude: -118.2437, displayName: 'Лос-Анджелес' },
  'лос-анджелес': { latitude: 34.0522, longitude: -118.2437, displayName: 'Лос-Анджелес' },
  toronto: { latitude: 43.6532, longitude: -79.3832, displayName: 'Торонто' },
  торонто: { latitude: 43.6532, longitude: -79.3832, displayName: 'Торонто' },
  tokyo: { latitude: 35.6762, longitude: 139.6503, displayName: 'Токио' },
  токио: { latitude: 35.6762, longitude: 139.6503, displayName: 'Токио' },
  beijing: { latitude: 39.9042, longitude: 116.4074, displayName: 'Пекин' },
  пекин: { latitude: 39.9042, longitude: 116.4074, displayName: 'Пекин' },
  dubai: { latitude: 25.2048, longitude: 55.2708, displayName: 'Дубай' },
  дубай: { latitude: 25.2048, longitude: 55.2708, displayName: 'Дубай' },
  sydney: { latitude: -33.8688, longitude: 151.2093, displayName: 'Сидней' },
  сидней: { latitude: -33.8688, longitude: 151.2093, displayName: 'Сидней' },
};

interface TrackedBody {
  body: Astronomy.Body;
  name: string;
  nameRu: string;
  type: 'moon' | 'sun' | 'planet';
}

const TRACKED_BODIES: TrackedBody[] = [
  { body: Astronomy.Body.Moon, name: 'Moon', nameRu: 'Луна', type: 'moon' },
  { body: Astronomy.Body.Sun, name: 'Sun', nameRu: 'Солнце', type: 'sun' },
  { body: Astronomy.Body.Mercury, name: 'Mercury', nameRu: 'Меркурий', type: 'planet' },
  { body: Astronomy.Body.Venus, name: 'Venus', nameRu: 'Венера', type: 'planet' },
  { body: Astronomy.Body.Mars, name: 'Mars', nameRu: 'Марс', type: 'planet' },
  { body: Astronomy.Body.Jupiter, name: 'Jupiter', nameRu: 'Юпитер', type: 'planet' },
  { body: Astronomy.Body.Saturn, name: 'Saturn', nameRu: 'Сатурн', type: 'planet' },
  { body: Astronomy.Body.Uranus, name: 'Uranus', nameRu: 'Уран', type: 'planet' },
  { body: Astronomy.Body.Neptune, name: 'Neptune', nameRu: 'Нептун', type: 'planet' },
];

/**
 * Resolves a city name (English or Russian) into geographic coordinates.
 */
export function resolveCityCoordinates(cityName: string): CityCoordinates | null {
  const normalized = cityName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return null;

  if (CITY_DICTIONARY[normalized]) {
    return CITY_DICTIONARY[normalized];
  }

  // Partial prefix/substring fallback for convenience
  for (const [key, coords] of Object.entries(CITY_DICTIONARY)) {
    if (key.includes(normalized) || normalized.includes(key)) {
      return coords;
    }
  }

  return null;
}

/**
 * Maps ecliptic Moon phase angle (0..360 deg) to a Russian lunar phase name.
 */
export function getMoonPhaseNameRu(phaseAngleDeg: number): string {
  const angle = ((phaseAngleDeg % 360) + 360) % 360;
  if (angle < 22.5 || angle >= 337.5) return 'Новолуние';
  if (angle < 67.5) return 'Растущий серп';
  if (angle < 112.5) return 'Первая четверть';
  if (angle < 157.5) return 'Растущая Луна';
  if (angle < 202.5) return 'Полнолуние';
  if (angle < 247.5) return 'Убывающая Луна';
  if (angle < 292.5) return 'Последняя четверть';
  return 'Убывающий серп';
}

/**
 * Computes bright solar system objects currently above the horizon (altitudeDeg > 0)
 * for the given observation Date and geographic coordinates.
 */
export function computeVisibleObjects(
  date: Date,
  latitude: number,
  longitude: number
): EphemerisObject[] {
  const observer = new Astronomy.Observer(latitude, longitude, 0);
  const results: EphemerisObject[] = [];

  for (const item of TRACKED_BODIES) {
    const eq = Astronomy.Equator(item.body, date, observer, true, true);
    const hor = Astronomy.Horizon(date, observer, eq.ra, eq.dec, 'normal');

    if (hor.altitude <= 0) {
      continue;
    }

    const illum = Astronomy.Illumination(item.body, date);
    let phaseFraction: number | null = null;
    let phaseNameRu: string | null = null;

    if (item.type === 'moon') {
      phaseFraction = Math.max(0, Math.min(1, Number(illum.phase_fraction.toFixed(3))));
      phaseNameRu = getMoonPhaseNameRu(Astronomy.MoonPhase(date));
    }

    results.push({
      name: item.name,
      nameRu: item.nameRu,
      type: item.type,
      altitudeDeg: Number(hor.altitude.toFixed(2)),
      azimuthDeg: Number(hor.azimuth.toFixed(2)),
      magnitude: Number(illum.mag.toFixed(2)),
      phaseFraction,
      phaseNameRu,
    });
  }

  return results;
}

/**
 * Resolves observation date & location from ExifContext (GPS or cityName) and
 * computes visible objects above the horizon.
 */
export function resolveEphemerisFromExif(exif: ExifContext): {
  ephemeris: EphemerisObject[];
  resolvedLocation: { latitude: number; longitude: number; cityName?: string } | null;
  usedDate: Date;
} {
  const parsedDate = exif.capturedAt ? new Date(exif.capturedAt) : new Date();
  const usedDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

  let latitude = exif.latitude ?? null;
  let longitude = exif.longitude ?? null;
  let cityName = exif.cityName ?? undefined;

  if ((latitude === null || longitude === null) && cityName) {
    const resolved = resolveCityCoordinates(cityName);
    if (resolved) {
      latitude = resolved.latitude;
      longitude = resolved.longitude;
      cityName = resolved.displayName;
    }
  }

  if (latitude === null || longitude === null) {
    return {
      ephemeris: [],
      resolvedLocation: null,
      usedDate,
    };
  }

  const ephemeris = computeVisibleObjects(usedDate, latitude, longitude);
  return {
    ephemeris,
    resolvedLocation: { latitude, longitude, cityName },
    usedDate,
  };
}
