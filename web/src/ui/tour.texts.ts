import { texts } from '../i18n/locale';

interface StopWords {
  title: string;
  say: string;
}

/** What to say at each stop of the demo tour; one or two sentences, for the presenter and the jury alike. */
export const TOUR_TEXTS = texts<{ label: string; of: (n: number, total: number) => string; next: string; back: string; end: string; openMap: string; start: string; stops: Record<string, StopWords> }>(
  {
    label: 'Demo tour',
    of: (n, total) => `${n} of ${total}`,
    next: 'Next',
    back: 'Back',
    end: 'End tour',
    openMap: 'Open the map',
    start: 'Demo tour',
    stops: {
      country: {
        title: 'The whole country',
        say: 'Every regional centre of Uzbekistan from MODIS: warmer than its ring at night everywhere, and by day except the desert cities, where bare ground around them is hotter.',
      },
      city: {
        title: 'Tashkent at 200 m',
        say: 'Landsat surface temperature, summers 2023–2025. Here the city is +1.8° over its 1.5 km ring (Landsat median); the country view’s +3.7° is MODIS at 1 km against its own ring: coarser pixels, another ring. Click any cell for its own answer.',
      },
      physics: {
        title: 'Why, in physics',
        say: 'An energy-balance model splits the heat island by factor: sealed ground heats it, street canyons and greenery cool it. Other, under the bars, is what they leave unexplained.',
      },
      layers: {
        title: 'Every term as a layer',
        say: 'Here, the sunlight each surface absorbs: dark roofs and asphalt take in the most. The Layers menu has the rest: heat into the air, evaporation, storage, the model against the satellite, each marked observed, derived, modelled or estimated.',
      },
      area: {
        title: 'Your own area',
        say: 'A drawn area over the dense, hot west of the city: its heat island against the ring around it, its factors, and what cool roofs would change there. Draw your own with Draw area.',
      },
      check: {
        title: 'Checked',
        say: 'Held-out 2 km blocks, the physics against Landsat cell by cell, MODIS, and the weather input against the Tashkent station.',
      },
    },
  },
  {
    label: 'Демо-тур',
    of: (n, total) => `${n} из ${total}`,
    next: 'Дальше',
    back: 'Назад',
    end: 'Закончить',
    openMap: 'Открыть карту',
    start: 'Демо-тур',
    stops: {
      country: {
        title: 'Вся страна',
        say: 'Каждый областной центр Узбекистана по MODIS: ночью все теплее своего кольца, днём — все, кроме пустынных, где голая земля вокруг горячее.',
      },
      city: {
        title: 'Ташкент, 200 м',
        say: 'Температура поверхности по Landsat, лето 2023–2025. Здесь город на +1,8° теплее кольца 1,5 км (медиана Landsat); на карте страны +3,7° — это MODIS 1 км против своего кольца: пиксели крупнее, кольцо другое. Клик по участку — ответ для него.',
      },
      physics: {
        title: 'Почему — физикой',
        say: 'Модель энергобаланса делит остров тепла по факторам: запечатанная земля греет, уличные каньоны и зелень охлаждают. «Прочее» под столбиками — что они не объяснили.',
      },
      layers: {
        title: 'Каждый член баланса — слой',
        say: 'Здесь — солнце, которое поглощает каждая поверхность: тёмные крыши и асфальт берут больше всего. В меню «Слои» остальное: тепло в воздух, испарение, накопление, модель против спутника; у каждого метка: наблюдение, вычислено, модель или оценка.',
      },
      area: {
        title: 'Своя область',
        say: 'Участок на плотном и жарком западе города: его остров тепла против кольца вокруг, его факторы и что дали бы там светлые крыши. Свой — кнопкой «Свой участок».',
      },
      check: {
        title: 'Проверено',
        say: 'Отложенные блоки по 2 км, физика против Landsat по каждому участку, MODIS и погода на входе против станции Ташкента.',
      },
    },
  },
);
