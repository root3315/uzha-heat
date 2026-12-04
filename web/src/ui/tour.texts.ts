import { texts } from '../i18n/locale';

interface StopWords {
  title: string;
  say: string;
}

interface TourWords {
  label: string;
  of: (n: number, total: number) => string;
  next: string;
  back: string;
  end: string;
  openMap: string;
  start: string;
  pause: string;
  play: string;
  /** What the search stop types into the search field. */
  searchFor: string;
  doneTitle: string;
  doneSay: string;
  about: string;
  stops: Record<string, StopWords>;
}

/** What to say at each stop of the demo tour; one or two short sentences, for the presenter and the jury alike. */
export const TOUR_TEXTS = texts<TourWords>(
  {
    label: 'Demo tour',
    of: (n, total) => `${n} of ${total}`,
    next: 'Next',
    back: 'Back',
    end: 'End tour',
    openMap: 'Open the map',
    start: 'Demo tour',
    pause: 'Pause',
    play: 'Play',
    searchFor: 'Chilonzor',
    doneTitle: 'That is the whole site',
    doneSay: 'Every figure comes from open satellite and population data, and the code is open. Open the map to look at your own city and area.',
    about: 'About the project',
    stops: {
      country: {
        title: 'The whole country, by day',
        say: 'Every regional centre of Uzbekistan from MODIS, each against the ring of land around it. By day the desert cities are cooler than their bare surroundings.',
      },
      night: {
        title: 'The same, at night',
        say: 'After dark every city holds its heat and is warmer than its ring. That is the heat island people sleep in.',
      },
      city: {
        title: 'Tashkent at 200 m',
        say: 'Landsat surface temperature, summers 2023–2025: the city’s answer first, its figure and where it sits on the scale. Isotherms draw the map, 2° a step.',
      },
      search: {
        title: 'Find a place',
        say: 'Type a district, a street, a school or coordinates. The map flies there and the panel answers for that spot.',
      },
      place: {
        title: 'Any cell, its own answer',
        say: 'Click any cell: its temperature against the city, and the causes the model finds for it. Sliders under the main cause ask what if.',
      },
      fly: {
        title: 'Over the hottest quarter in 3D',
        say: 'One click tilts the map: every building stands at its height and takes the colour of the ground it stands on. The camera circles the city’s hottest neighbourhood.',
      },
      causes: {
        title: 'Causes on the map',
        say: 'Hatching marks what heats each quarter, and the section from A to B shows temperature and causes along a line. Drag its ends anywhere.',
      },
      physics: {
        title: 'Why, in physics',
        say: 'An energy-balance model splits the heat island by factor: sealed ground heats it, greenery cools it. Other is what the factors leave unexplained.',
      },
      layers: {
        title: 'Every term as a layer',
        say: 'Here, the sunlight each surface absorbs, with its key. The Layers menu has the rest, each marked observed, derived, modelled or estimated.',
      },
      passes: {
        title: 'One morning against three summers',
        say: 'Recent Landsat passes, one a month, on the same cells: this summer repeats the map closely, winter blurs it. Each bar shows how alike a month is.',
      },
      swipe: {
        title: 'Day and night side by side',
        say: 'Drag the bar to compare the summer day with the night over the same streets. Each side keeps its own key.',
      },
      exposure: {
        title: 'Who is most exposed',
        say: 'People, districts, schools and clinics on the city’s hottest tenth, from the population grid. Click a row to see it on the map.',
      },
      draw: {
        title: 'Draw your own area',
        say: 'Click corners on the map and close the shape. The area gets its own heat island against the ring around it.',
      },
      measure: {
        title: 'Try a measure here',
        say: 'Pick a measure, set how much, and the physics is solved again for each cell. Here, cool roofs over the drawn area.',
      },
      export: {
        title: 'Take the data with you',
        say: 'Every cell as CSV or GeoJSON, and the map as a PNG with its key. Share copies a link to exactly this view.',
      },
      report: {
        title: 'A report to print',
        say: 'One document for the city: key figures, the hottest places, the causes, the physics and what measures would do. Print it or save it as a PDF.',
      },
      check: {
        title: 'Checked',
        say: 'Held-out 2 km blocks, the physics against Landsat cell by cell, MODIS, and the weather input against the Tashkent station. Every check is on the method page.',
      },
      about: {
        title: 'About the project',
        say: 'What a heat island is, why cities get hot, and how to read the results. The method and its uncertainty, in plain words.',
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
    pause: 'Пауза',
    play: 'Играть',
    searchFor: 'Чиланзар',
    doneTitle: 'Это весь сайт',
    doneSay: 'Все цифры — из открытых спутниковых данных и данных о населении, код открыт. Откройте карту и посмотрите свой город и свой участок.',
    about: 'О проекте',
    stops: {
      country: {
        title: 'Вся страна, днём',
        say: 'Каждый областной центр Узбекистана по MODIS, каждый против кольца земли вокруг. Днём пустынные города прохладнее голой земли вокруг них.',
      },
      night: {
        title: 'Она же ночью',
        say: 'После заката каждый город держит тепло и теплее своего кольца. В этом острове тепла люди спят.',
      },
      city: {
        title: 'Ташкент, 200 м',
        say: 'Температура поверхности по Landsat, лето 2023–2025: сначала ответ для города, цифра и её место на шкале. Карту рисуют изотермы, шаг 2°.',
      },
      search: {
        title: 'Найти место',
        say: 'Район, улица, школа или координаты. Карта летит туда, а панель отвечает для этого места.',
      },
      place: {
        title: 'Любой участок — свой ответ',
        say: 'Клик по участку: его температура против города и причины, которые находит модель. Ползунки под главной причиной спрашивают «а что если».',
      },
      fly: {
        title: 'Над самым жарким кварталом в 3D',
        say: 'Один клик наклоняет карту: каждый дом встаёт в свою высоту и берёт цвет земли под ним. Камера облетает самый жаркий район города.',
      },
      causes: {
        title: 'Причины на карте',
        say: 'Штриховка показывает, что греет каждый квартал, а разрез от A до B — температуру и причины вдоль линии. Концы можно тянуть.',
      },
      physics: {
        title: 'Почему — физикой',
        say: 'Модель энергобаланса делит остров тепла по факторам: запечатанная земля греет, зелень охлаждает. «Прочее» — то, что факторы не объяснили.',
      },
      layers: {
        title: 'Каждый член баланса — слой',
        say: 'Здесь — солнце, которое поглощает каждая поверхность, с легендой. В меню «Слои» остальное, у каждого метка: наблюдение, вычислено, модель или оценка.',
      },
      passes: {
        title: 'Одно утро против трёх лет',
        say: 'Свежие пролёты Landsat, по одному в месяц, на тех же участках: это лето почти повторяет карту, зима её размывает. Столбик — насколько месяц похож на лето.',
      },
      swipe: {
        title: 'День и ночь рядом',
        say: 'Тяните полосу, чтобы сравнить летний день с ночью над теми же улицами. У каждой стороны своя легенда.',
      },
      exposure: {
        title: 'Кому жарче всего',
        say: 'Люди, районы, школы и поликлиники на самой горячей десятой части города, по сетке населения. Клик по строке покажет место на карте.',
      },
      draw: {
        title: 'Свой участок',
        say: 'Кликайте углы на карте и замкните фигуру. У участка свой остров тепла против кольца вокруг.',
      },
      measure: {
        title: 'Попробовать меру здесь',
        say: 'Выберите меру и сколько, и физика решается заново для каждого участка. Здесь — светлые крыши на нарисованном участке.',
      },
      export: {
        title: 'Данные с собой',
        say: 'Все участки в CSV или GeoJSON, карта — PNG с легендой. «Поделиться» копирует ссылку ровно на этот вид.',
      },
      report: {
        title: 'Отчёт для печати',
        say: 'Один документ для города: главные цифры, самые горячие места, причины, физика и что дали бы меры. Печать или PDF.',
      },
      check: {
        title: 'Проверено',
        say: 'Отложенные блоки по 2 км, физика против Landsat по каждому участку, MODIS и погода на входе против станции Ташкента. Все проверки — на странице метода.',
      },
      about: {
        title: 'О проекте',
        say: 'Что такое остров тепла, почему города перегреваются и как читать результаты. Метод и его неопределённость — простыми словами.',
      },
    },
  },
);
