import { texts } from '../i18n/locale';

interface StopWords {
  title: string;
  say: string;
}

/** What to say at each stop of the demo tour; one or two sentences, for the presenter and the jury alike. */
export const TOUR_TEXTS = texts<{ label: string; of: (n: number, total: number) => string; next: string; back: string; end: string; start: string; stops: Record<string, StopWords> }>(
  {
    label: 'Demo tour',
    of: (n, total) => `${n} of ${total}`,
    next: 'Next',
    back: 'Back',
    end: 'End tour',
    start: 'Demo tour',
    stops: {
      country: {
        title: 'The whole country',
        say: 'Every regional centre of Uzbekistan from MODIS: warmer than its ring at night everywhere, and by day except the desert cities, where bare ground around them is hotter.',
      },
      city: {
        title: 'Tashkent at 200 m',
        say: 'Landsat surface temperature, summers 2023–2025. The panel answers where it is hot and why; click any cell for its own answer.',
      },
      physics: {
        title: 'Why, in physics',
        say: 'An energy-balance model splits the heat island by factor: sealed ground heats it, street canyons and greenery cool it. Other is what the factors leave unexplained.',
      },
      layers: {
        title: 'Every term as a layer',
        say: 'Sunlight absorbed, heat into the air, evaporation, storage, the model against the satellite. Each layer says whether it is observed, derived, modelled or estimated.',
      },
      area: {
        title: 'Your own area',
        say: 'Draw a neighbourhood: its heat island against the ring around it, its factors, and what a measure would change there.',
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
    start: 'Демо-тур',
    stops: {
      country: {
        title: 'Вся страна',
        say: 'Каждый областной центр Узбекистана по MODIS: ночью все теплее своего кольца, днём — все, кроме пустынных, где голая земля вокруг горячее.',
      },
      city: {
        title: 'Ташкент, 200 м',
        say: 'Температура поверхности по Landsat, лето 2023–2025. Панель отвечает, где жарко и почему; клик по участку — ответ для него.',
      },
      physics: {
        title: 'Почему — физикой',
        say: 'Модель энергобаланса делит остров тепла по факторам: запечатанная земля греет, уличные каньоны и зелень охлаждают. «Прочее» — что факторы не объяснили.',
      },
      layers: {
        title: 'Каждый член баланса — слой',
        say: 'Поглощённое солнце, тепло в воздух, испарение, накопление, модель против спутника. У каждого слоя метка: наблюдение, вычислено, модель или оценка.',
      },
      area: {
        title: 'Своя область',
        say: 'Обведите квартал: его остров тепла против кольца вокруг, его факторы и что дала бы там мера.',
      },
      check: {
        title: 'Проверено',
        say: 'Отложенные блоки по 2 км, физика против Landsat по каждому участку, MODIS и погода на входе против станции Ташкента.',
      },
    },
  },
);
