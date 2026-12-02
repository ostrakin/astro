import type { AnalysisResult, EphemerisObject, ExifContext } from '@/lib/schemas';
import { resolveEphemerisFromExif } from '@/lib/ephemeris';

export type MockScenario = 'orion' | 'moon' | 'not_sky';

export function detectMockScenario(
  mockScenario?: string,
  filename?: string
): MockScenario {
  const hint = `${mockScenario ?? ''} ${filename ?? ''}`.toLowerCase();

  if (
    hint.includes('not_sky') ||
    hint.includes('not-sky') ||
    hint.includes('non-sky') ||
    hint.includes('nonsky') ||
    hint.includes('cat') ||
    hint.includes('selfie') ||
    hint.includes('room')
  ) {
    return 'not_sky';
  }

  if (hint.includes('moon') || hint.includes('luna') || hint.includes('луна')) {
    return 'moon';
  }

  return 'orion';
}

export function buildMockAnalysisResult(params: {
  scenario: MockScenario;
  exif: ExifContext;
  ephemeris: EphemerisObject[];
  imageWidth?: number;
  imageHeight?: number;
}): AnalysisResult {
  const { scenario, exif, ephemeris, imageWidth, imageHeight } = params;

  if (scenario === 'not_sky') {
    return {
      status: 'NOT_SKY',
      objects: [],
      exif,
      ephemeris,
      sceneClassification: 'not_sky',
      summaryRu:
        'На фото не найдено космических объектов. Попробуйте загрузить чёткий снимок ночного неба, созвездий, Луны или ярких планет с минимальной засветкой.',
      warnings: ['Кадр не распознан как астрономический снимок — астрометрический поиск пропущен.'],
      mockMode: true,
      imageWidth,
      imageHeight,
    };
  }

  if (scenario === 'moon') {
    const moonEphemeris = ephemeris.find((item) => item.type === 'moon');
    const phaseSuffix =
      moonEphemeris?.phaseNameRu && moonEphemeris.phaseFraction !== null && moonEphemeris.phaseFraction !== undefined
        ? ` Фаза по эфемеридам: ${moonEphemeris.phaseNameRu} (${Math.round(moonEphemeris.phaseFraction * 100)}%).`
        : '';

    return {
      status: 'SUCCESS',
      objects: [
        {
          id: 'moon-disk',
          name: 'Moon',
          catalogId: 'Luna',
          nameRu: 'Луна',
          type: 'moon',
          source: 'vision',
          confidence: 0.98,
          xPercent: 50,
          yPercent: 50,
          radiusPercent: 34,
          magnitude: moonEphemeris?.magnitude ?? -12.4,
          distance: '384 400 км',
          descriptionRu: `Естественный спутник Земли крупным планом.${phaseSuffix}`,
        },
        {
          id: 'mare-tranquillitatis',
          name: 'Mare Tranquillitatis',
          catalogId: 'Mare Tranquillitatis',
          nameRu: 'Море Спокойствия',
          type: 'other',
          source: 'vision',
          confidence: 0.91,
          xPercent: 58,
          yPercent: 44,
          radiusPercent: 9,
          descriptionRu:
            'Обширная базальтовая равнина на видимой стороне Луны, место посадки миссии «Аполлон-11».',
        },
        {
          id: 'crater-tycho',
          name: 'Tycho Crater',
          catalogId: 'Tycho',
          nameRu: 'Кратер Тихо',
          type: 'other',
          source: 'vision',
          confidence: 0.93,
          xPercent: 46,
          yPercent: 72,
          radiusPercent: 5,
          descriptionRu:
            'Молодой ударный кратер диаметром 85 км в южном полушарии Луны, известный яркой системой лучей.',
        },
        {
          id: 'crater-copernicus',
          name: 'Copernicus Crater',
          catalogId: 'Copernicus',
          nameRu: 'Кратер Коперник',
          type: 'other',
          source: 'vision',
          confidence: 0.9,
          xPercent: 39,
          yPercent: 46,
          radiusPercent: 5,
          descriptionRu:
            'Крупный лунный кратер диаметром около 93 км с чётким валом и центральными горками.',
        },
      ],
      exif,
      ephemeris,
      sceneClassification: 'moon_planet_closeup',
      summaryRu: `На снимке запечатлена Луна крупным планом с различимыми морями и ударными кратерами (Море Спокойствия, Тихо, Коперник).${phaseSuffix}`,
      warnings: [],
      mockMode: true,
      imageWidth,
      imageHeight,
    };
  }

  // Default scenario: Orion star field
  return {
    status: 'SUCCESS',
    objects: [
      {
        id: 'betelgeuse',
        name: 'Betelgeuse',
        catalogId: 'Alpha Ori',
        nameRu: 'Бетельгейзе',
        type: 'star',
        source: 'astrometry',
        confidence: 0.99,
        xPercent: 34,
        yPercent: 28,
        radiusPercent: 4,
        magnitude: 0.42,
        distance: '548 св. лет',
        descriptionRu:
          'Яркий красный сверхгигант в левом плече созвездия Ориона (Alpha Orionis).',
      },
      {
        id: 'rigel',
        name: 'Rigel',
        catalogId: 'Beta Ori',
        nameRu: 'Ригель',
        type: 'star',
        source: 'astrometry',
        confidence: 0.99,
        xPercent: 68,
        yPercent: 76,
        radiusPercent: 4,
        magnitude: 0.13,
        distance: '863 св. лет',
        descriptionRu:
          'Голубой сверхгигант и самая яркая звезда созвездия Ориона (Beta Orionis).',
      },
      {
        id: 'alnilam',
        name: 'Alnilam',
        catalogId: 'Epsilon Ori',
        nameRu: 'Альнилам (Пояс Ориона)',
        type: 'star',
        source: 'astrometry',
        confidence: 0.97,
        xPercent: 51,
        yPercent: 52,
        radiusPercent: 3.5,
        magnitude: 1.69,
        distance: '1344 св. лет',
        descriptionRu:
          'Центральная звезда знаменитого астеризма Пояс Ориона, горячий голубой сверхгигант.',
      },
      {
        id: 'm42',
        name: 'Orion Nebula',
        catalogId: 'M42',
        nameRu: 'Туманность Ориона',
        type: 'nebula',
        source: 'astrometry',
        confidence: 0.98,
        xPercent: 52,
        yPercent: 64,
        radiusPercent: 6,
        magnitude: 4.0,
        distance: '1344 св. лет',
        descriptionRu:
          'Диффузная эмиссионная туманность и область активного звездообразования южнее Пояса Ориона.',
      },
    ],
    exif,
    ephemeris,
    sceneClassification: 'star_field',
    summaryRu:
      'Звёздное поле созвездия Ориона: подтверждены сверхгиганты Бетельгейзе и Ригель, Пояс Ориона и Большая туманность Ориона (M42).',
    warnings: [],
    mockMode: true,
    imageWidth,
    imageHeight,
  };
}

export function runMockPipeline(params: {
  mockScenario?: string;
  filename?: string;
  exif: ExifContext;
  imageWidth?: number;
  imageHeight?: number;
}): AnalysisResult {
  const scenario = detectMockScenario(params.mockScenario, params.filename);
  const { ephemeris } = resolveEphemerisFromExif(params.exif);

  return buildMockAnalysisResult({
    scenario,
    exif: params.exif,
    ephemeris,
    imageWidth: params.imageWidth,
    imageHeight: params.imageHeight,
  });
}
