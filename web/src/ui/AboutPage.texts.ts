import { genitive, locative } from '../i18n/russian';
import { texts } from '../i18n/locale';
import { pluralEn, pluralRu } from '../i18n/plural';

const NBSP = ' ';

/** A figure with what it refers to (period, area) and where it comes from. */
export interface SourcedFact {
  figure: string;
  text: string;
  source: string;
  url: string;
}

/** Sources from docs/problem.md; air temperatures and money, not the satellite's surface. */
const URLS = {
  july2025: 'https://kun.uz/en/news/2025/08/07/july-2025-goes-down-as-one-of-uzbekistans-driest-and-hottest-months',
  july2026: 'https://kun.uz/en/news/2026/08/07/july-heat-shatters-temperature-records-across-uzbekistan',
  worldBank: 'https://www.worldbank.org/en/news/press-release/2025/06/23/extreme-heat-could-cost-cities-in-europe-and-central-asia-2-5-of-gdp-annually-by-2050',
  landsat: 'https://www.usgs.gov/landsat-missions/landsat-collection-2-level-2-science-products',
  era5: 'https://open-meteo.com/en/docs/historical-weather-api',
};

export const ABOUT_URLS = URLS;

/** What has changed lately: each figure says when, where and who measured it. */
export const TREND_FACTS = texts<readonly SourcedFact[]>(
  [
    {
      figure: '11 days',
      text: 'at +40° or more in Tashkent in July 2025, the second highest count since records began. Air temperature at the city’s weather station.',
      source: 'Uzhydromet',
      url: URLS.july2025,
    },
    {
      figure: '+1.3…2.3°',
      text: 'above normal: mean air temperature of July 2026 across the regions of Uzbekistan.',
      source: 'Uzhydromet',
      url: URLS.july2026,
    },
    {
      figure: '2.5% of GDP',
      text: 'a year by 2050 is what extreme heat could cost cities in Europe and Central Asia, where hot days in large cities could triple. A projection for the region, not for one city.',
      source: 'World Bank, 2025',
      url: URLS.worldBank,
    },
  ],
  [
    {
      figure: '11 дней',
      text: 'с +40° и выше в Ташкенте в июле 2025, второй результат за всю историю наблюдений. Температура воздуха на метеостанции города.',
      source: 'Узгидромет',
      url: URLS.july2025,
    },
    {
      figure: '+1,3…2,3°',
      text: 'выше нормы: средняя температура воздуха в июле 2026 по регионам Узбекистана.',
      source: 'Узгидромет',
      url: URLS.july2026,
    },
    {
      figure: '2,5% ВВП',
      text: 'в год к 2050 может отнимать жара у городов Европы и Центральной Азии, жарких дней в крупных городах может стать втрое больше. Прогноз для региона, не для одного города.',
      source: 'Всемирный банк, 2025',
      url: URLS.worldBank,
    },
  ],
);

/** One mechanism: what it is in plain words and where it sits in the theory notes. */
export interface Mechanism {
  name: string;
  text: string;
  eq: string;
}

export const ABOUT_TEXTS = texts(
  {
    title: 'About',
    lead: 'What a heat island is, why cities get hot, and what UzHa can and cannot tell you.',
    back: 'Back to the map',
    contents: 'On this page',
    eq: (numbers: string) => `theory notes, Eq.${NBSP}${numbers}`,
    problem: {
      title: 'The problem',
      text:
        'Heat makes people ill and kills, mostly older people, small children and poorer households, who have the fewest ways to get away from it. ' +
        'It also drives up power demand for cooling.',
      source: 'World Bank, 2025',
      factsLead: 'In Uzbekistan:',
    },
    trend: {
      title: 'What is changing',
      note: 'These are air temperatures from weather stations. The numbers further down are surface temperatures from a satellite: a different quantity.',
    },
    island: {
      title: 'What a heat island is',
      text:
        'A surface urban heat island (SUHI) is how much hotter the ground and roofs of a city are than the land around it, both seen by the same satellite at the same moment:',
      formula: 'SUHI = LST(city) − LST(reference)',
      reference:
        'LST is land-surface temperature. The reference is the ring of land around the city line. Both sides come from the same scenes, so the time of day and the weather match.',
      numbers: (city: string, period: string, scenes: number, inside: string, outside: string, suhi: string) =>
        `${city}, ${period}, median of ${scenes} clear summer Landsat scenes on a 200 m grid: ${inside} inside the city line, ${outside} in the ring, so SUHI is ${suhi}.`,
      mean: (mean: string) => ` With means instead of medians it is ${mean}; the physics model below works with means, because only means split exactly into parts.`,
      source: 'USGS Landsat 8/9 Collection 2 Level-2',
      figure: (city: string) => `Surface temperature along a line across ${city}: higher over the city than over the ring around it`,
      ring: 'ring',
      city: 'city',
    },
    surface: {
      title: 'Surface or air',
      text:
        'The satellite reads the temperature of the surface itself: a roof, asphalt, a tree crown, bare soil. A weather station reads the air 2 m above the ground, in the shade. ' +
        'In the sun a dark roof is far hotter than the air above it, and a watered lawn can be cooler.',
      numbers: (city: string, hour: number, days: number, air: string, surface: string) =>
        `At the time of the Landsat pass (about ${hour}:00 local time) the air in ${city} averaged ${air} over ${days} ${pluralEn(days, ['day', 'days'])}, while the median surface inside the city line was ${surface}.`,
      sources: 'Air: ERA5 reanalysis via Open-Meteo. Surface: Landsat.',
      after:
        'So +44° on this map and +44° in a weather forecast are different things. The map shows where surfaces heat up; how hot it feels also depends on the air, humidity, wind and shade. ' +
        'Landsat passes in the late morning and never at night, so the map says nothing direct about night heat.',
    },
    why: {
      title: 'Why cities get hot',
      lead: 'A surface warms until the energy it gets equals the energy it loses. A city changes both sides of that balance.',
      leadEq: '4–6',
      day: 'By day',
      night: 'By night',
      also: 'Also',
      dayItems: [
        {
          name: 'Sunlight and albedo',
          text: 'Albedo is the share of sunlight a surface reflects. Dark roofs and asphalt reflect little and absorb the rest.',
          eq: '7–9',
        },
        {
          name: 'Shade and evaporation',
          text:
            'Trees block the sun, and leaves and wet soil spend energy on evaporating water instead of on getting hotter. Roofs, roads and paving have no water to spend.',
          eq: '30–32',
        },
        {
          name: 'Wind',
          text: 'Moving air carries heat off a surface. Buildings slow the wind near the ground but also stir it, so a rough district can shed heat better than an open lot.',
          eq: '22–24',
        },
      ] as Mechanism[],
      nightItems: [
        {
          name: 'Longwave radiation',
          text: 'Every surface glows in the infrared and cools that way. The air and the sky send part of it back.',
          eq: '10–14',
        },
        {
          name: 'Street geometry',
          text: 'A narrow street sees little open sky. Its walls trade heat with each other instead of losing it to the sky, so it cools slowly after sunset.',
          eq: '20',
        },
        {
          name: 'Stored heat',
          text: 'Concrete, brick and asphalt soak up heat by day and give it back in the evening and at night.',
          eq: '33–38',
        },
      ] as Mechanism[],
      water: {
        name: 'Water',
        text: 'Rivers, canals and ponds take up heat and evaporate water, so by day they stay cooler than the land around them.',
        eq: '42–43',
      } as Mechanism,
      human: {
        name: 'Human-made heat',
        text: 'Traffic, air conditioners and industry release heat of their own.',
        eq: '44–46',
      } as Mechanism,
      humanNumbers: (city: string, inside: string, ring: string, rn: string) =>
        ` In the model of ${city} that is ${inside} inside the city line and ${ring} in the ring, small next to ${rn} of net radiation at the time of the pass.`,
      nightNote: 'Landsat sees only the late morning, so the night mechanisms are explained here but this app does not measure them.',
    },
    does: {
      title: 'What this project does',
      lead: 'UzHa takes summer Landsat surface temperatures on a 200 m grid and:',
      items: [
        'maps where the surface is hottest and how much hotter the city is than the ring around it;',
        'explains the pattern with a statistical model (gradient boosting, with SHAP values that split each cell’s temperature among its factors);',
        'explains it again with a physics model that balances the energy of seven surface types in each cell: trees, grass, bare ground, roofs, roads, paving and water;',
        'estimates what a measure would change: the physics model is run again with, say, brighter roofs, and the two temperatures are compared.',
      ],
      itemsEq: '54–59',
      notTitle: 'What it does not claim',
      not: [
        'It does not measure air temperature or night heat.',
        'It does not say how hot it feels to a person or who is at risk.',
        'A factor’s contribution is what the model attributes to it, not a measured cause.',
        'A scenario is a model estimate for the surface at about 11:00, not a promise of cooler air.',
      ],
      physicsCities: (names: string) =>
        `Physics results are published only for ${names}. In the other cities the physics model does not reproduce the satellite well enough, so they get the statistical model only.`,
    },
    read: {
      title: 'How to read the results',
      chartTitle: 'The factor chart',
      chart:
        'Each bar is how many degrees a group of factors adds to (+) or takes from (−) the difference between the city and the ring. To get it, the model is run with that group ' +
        'set to its value in the ring, and the change is averaged over every order in which the groups could be reset (a Shapley value). That way the bars and Other add up exactly to the observed difference.',
      chartEq: '57–59',
      budgetLead: (city: string, observed: string) => `${city}, surface inside the city line minus the ring, area means: ${observed}.`,
      budgetSource: 'UzHa physics model',
      other: 'Other',
      otherTitle: 'The Other bar',
      otherText:
        'Other is what is left: the observed difference minus the sum of the bars. It is an accounting remainder, not a heat source, and never a hidden “human heat”. ' +
        'It holds whatever the model leaves out or gets wrong: missing data, detail finer than a pixel, a reference ring that is not a perfect match, satellite error.',
      otherEq: '63',
      otherNumbers: (city: string, other: string, observed: string, gap: string | null) =>
        `In ${city} Other is ${other} of ${observed}` + (gap ? `; ${gap} of it is where the model misses the satellite.` : '.'),
      addTitle: 'Why the parts do not simply add up',
      add:
        'Factors interact: shade matters less where the ground is already wet, and a bright roof matters less under a tree. Resetting factors one at a time gives numbers that do not sum ' +
        'to the total; the Shapley average shares the interactions out so the chart does. Scenarios are separate runs: two measures on the same cells do less together than the sum of their results.',
      scenariosTitle: 'Scenario results',
      scenarios:
        'A scenario changes one thing on every suitable cell, for example roof albedo to 0.55, and reruns the model with the same weather. The result is given twice: on the treated surfaces, ' +
        'and averaged over the whole city. The second is smaller because most of the city is not treated.',
    },
    method: {
      title: 'Method and uncertainty',
      cv:
        'Every score is out of sample. The city is cut into 2 km blocks; the model is fitted without one fifth of them and scored on those, five times over. Neighbouring cells are alike, ' +
        'so a random split would flatter the score.',
      r2: 'R² is the share of the differences between cells that a model reproduces: 1 is perfect, 0 is no better than the city mean.',
      main: (type: string, city: string) => `${city}: statistical model (${type})`,
      physics: (city: string) => `${city}: physics model`,
      hybrid: (city: string) => `${city}: physics with a learned correction`,
      skill: (r2: string, error: string) => `R² ${r2}, mean error ${error}`,
      skillSource: 'Held-out blocks. Source: UzHa pipeline (city data and physics.json).',
      ranges: (low: number, high: number, replicates: number) =>
        `Scenario ranges are the ${low}–${high}% spread over ${replicates} refits of the physics parameters on bootstrap resamples of the blocks. Only the fitted parameters vary; ` +
        'the inputs (albedo, surface shares, waste heat, the ERA5 weather) are held fixed, so the real uncertainty is wider than the ranges shown.',
      rangesEq: '60–63',
      weakTitle: 'Where the results are least reliable',
      weak: [
        'One weather value for the whole city: ERA5 has a 25 km grid, so the air changes only with height and how built-up a cell is.',
        'Who waters what is an assumption: every green surface inside the city line counts as watered.',
        'Materials of roofs and paving are classes from the literature, not measured roof by roof; waste heat is a 1 km estimate.',
        'There are no flux towers in Uzbekistan, so heating of the air and evaporation are never checked directly, only the surface temperature.',
        'Inside one surface type the model varies about half as much as Landsat: it lacks per-cell detail on materials, watering and street air.',
      ],
    },
    glossary: {
      title: 'Glossary',
      terms: [
        { term: 'Albedo', text: 'Share of sunlight a surface reflects, from 0 (absorbs all) to 1 (reflects all). Fresh asphalt is near 0.05, a white roof 0.6 or more.' },
        { term: 'Emissivity', text: 'How well a surface gives off heat as infrared light, from 0 to 1. Most natural and building surfaces are 0.9–0.98.' },
        { term: 'LST', text: 'Land-surface temperature: the temperature of the surface itself, worked out from the infrared a satellite receives.' },
        { term: 'SUHI', text: 'Surface urban heat island: LST of the city minus LST of the reference around it.' },
        { term: 'Sky-view factor', text: 'Share of the sky a point on the ground can see, from 0 (a closed courtyard) to 1 (an open field).' },
        { term: 'Sensible heat', text: 'Heat a surface passes to the air by contact; it warms the air.' },
        { term: 'Latent heat', text: 'Energy spent on evaporating water. It cools the surface without warming the air.' },
        { term: 'Heat storage', text: 'Heat taken into roofs, walls and the ground by day and released later.' },
        { term: 'Anthropogenic heat', text: 'Heat released by people: traffic, buildings, air conditioners, industry.' },
        { term: 'Reference ring', text: 'The strip of land around the city line that the city is compared with.' },
        { term: 'Residual', text: 'What is left after subtracting what a model explains. The Other bar is one.' },
        { term: 'Shapley value', text: 'A fair way to split a total among factors that interact: each factor’s effect averaged over every order of adding them.' },
        { term: 'Counterfactual', text: 'The same place in the same weather with one thing changed, computed by the model, not observed.' },
      ],
    },
  },
  {
    title: 'О проекте',
    lead: 'Что такое остров тепла, почему города перегреваются и что UzHa может и не может сказать.',
    back: 'Назад к карте',
    contents: 'На этой странице',
    eq: (numbers) => `теория, ур.${NBSP}${numbers}`,
    problem: {
      title: 'Проблема',
      text:
        'Жара вызывает болезни и смерти, чаще всего у пожилых, маленьких детей и бедных семей: им труднее всего от неё укрыться. ' +
        'А ещё она поднимает спрос на электричество для охлаждения.',
      source: 'Всемирный банк, 2025',
      factsLead: 'В Узбекистане:',
    },
    trend: {
      title: 'Что меняется',
      note: 'Это температура воздуха по метеостанциям. Ниже на странице температура поверхности со спутника: это другая величина.',
    },
    island: {
      title: 'Что такое остров тепла',
      text:
        'Поверхностный городской остров тепла (SUHI) — насколько земля и крыши города горячее земли вокруг него, если смотреть одним спутником в один и тот же момент:',
      formula: 'SUHI = LST(город) − LST(фон)',
      reference:
        'LST — температура поверхности земли. Фон — кольцо земли вокруг черты города. Обе стороны берутся с одних и тех же снимков, поэтому время суток и погода совпадают.',
      numbers: (city, period, scenes, inside, outside, suhi) =>
        `${city}, ${period}, медиана ${scenes} ясных летних снимков Landsat на сетке 200 м: ${inside} в черте города, ${outside} в кольце, значит SUHI ${suhi}.`,
      mean: (mean) => ` По средним, а не по медианам, ${mean}; физическая модель ниже работает со средними, потому что только среднее точно делится на части.`,
      source: 'USGS Landsat 8/9 Collection 2 Level-2',
      figure: (city) => `Температура поверхности по линии через ${city}: над городом выше, чем над кольцом вокруг`,
      ring: 'кольцо',
      city: 'город',
    },
    surface: {
      title: 'Поверхность или воздух',
      text:
        'Спутник измеряет температуру самой поверхности: крыши, асфальта, кроны дерева, голой земли. Метеостанция измеряет воздух в 2 м над землёй, в тени. ' +
        'На солнце тёмная крыша гораздо горячее воздуха над ней, а политый газон может быть холоднее.',
      numbers: (city, hour, days, air, surface) =>
        `В момент пролёта Landsat (около ${hour}:00 по местному времени) воздух в ${locative(city)} в среднем за ${days} ${pluralRu(days, ['день', 'дня', 'дней'])} был ${air}, а медиана поверхности в черте города ${surface}.`,
      sources: 'Воздух: реанализ ERA5 через Open-Meteo. Поверхность: Landsat.',
      after:
        '+44° на этой карте и +44° в прогнозе погоды — разные вещи. Карта показывает, где нагреваются поверхности; насколько жарко человеку, зависит ещё от воздуха, влажности, ветра и тени. ' +
        'Landsat пролетает поздним утром и никогда ночью, поэтому про ночную жару карта прямо ничего не говорит.',
    },
    why: {
      title: 'Почему города перегреваются',
      lead: 'Поверхность нагревается, пока приход энергии не сравняется с расходом. Город меняет обе стороны этого баланса.',
      leadEq: '4–6',
      day: 'Днём',
      night: 'Ночью',
      also: 'И ещё',
      dayItems: [
        {
          name: 'Солнце и альбедо',
          text: 'Альбедо — доля солнечного света, которую поверхность отражает. Тёмные крыши и асфальт отражают мало, остальное поглощают.',
          eq: '7–9',
        },
        {
          name: 'Тень и испарение',
          text: 'Деревья закрывают солнце, а листья и влажная почва тратят энергию на испарение воды, а не на нагрев. Крышам, дорогам и плитке тратить нечего.',
          eq: '30–32',
        },
        {
          name: 'Ветер',
          text: 'Движущийся воздух уносит тепло с поверхности. Дома тормозят ветер у земли, но и перемешивают его, поэтому неровный квартал может отдавать тепло лучше пустыря.',
          eq: '22–24',
        },
      ],
      nightItems: [
        {
          name: 'Длинноволновое излучение',
          text: 'Любая поверхность светится в инфракрасном и так остывает. Воздух и небо возвращают часть этого тепла.',
          eq: '10–14',
        },
        {
          name: 'Геометрия улиц',
          text: 'Узкая улица видит мало открытого неба. Стены обмениваются теплом друг с другом, а не отдают его небу, поэтому после заката улица остывает медленно.',
          eq: '20',
        },
        {
          name: 'Запасённое тепло',
          text: 'Бетон, кирпич и асфальт днём набирают тепло, а вечером и ночью отдают.',
          eq: '33–38',
        },
      ],
      water: {
        name: 'Вода',
        text: 'Реки, каналы и пруды забирают тепло и испаряют воду, поэтому днём они холоднее земли вокруг.',
        eq: '42–43',
      },
      human: {
        name: 'Тепло от людей',
        text: 'Машины, кондиционеры и промышленность выделяют собственное тепло.',
        eq: '44–46',
      },
      humanNumbers: (city, inside, ring, rn) =>
        ` В модели ${genitive(city)} это ${inside} в черте города и ${ring} в кольце: немного рядом с ${rn} радиационного баланса в момент пролёта.`,
      nightNote: 'Landsat видит только позднее утро, поэтому ночные механизмы здесь описаны, но приложение их не измеряет.',
    },
    does: {
      title: 'Что делает проект',
      lead: 'UzHa берёт летнюю температуру поверхности Landsat на сетке 200 м и:',
      items: [
        'показывает, где поверхность горячее всего и насколько город горячее кольца вокруг;',
        'объясняет картину статистической моделью (градиентный бустинг и значения SHAP, которые делят температуру каждого участка между факторами);',
        'объясняет её ещё раз физической моделью: баланс энергии семи типов поверхности в каждом участке — деревья, трава, голый грунт, крыши, дороги, покрытия и вода;',
        'оценивает, что изменит мера: физическая модель считается ещё раз, например со светлыми крышами, и две температуры сравниваются.',
      ],
      itemsEq: '54–59',
      notTitle: 'Чего проект не утверждает',
      not: [
        'Он не измеряет температуру воздуха и ночную жару.',
        'Он не говорит, насколько жарко человеку и кто в группе риска.',
        'Вклад фактора — то, что ему приписывает модель, а не измеренная причина.',
        'Сценарий — оценка модели для поверхности около 11:00, а не обещание прохладного воздуха.',
      ],
      physicsCities: (names) =>
        `Результаты физики опубликованы только для: ${names}. В остальных городах физическая модель воспроизводит спутник недостаточно хорошо, там только статистическая модель.`,
    },
    read: {
      title: 'Как читать результаты',
      chartTitle: 'График факторов',
      chart:
        'Каждый столбик — на сколько градусов группа факторов добавляет (+) или убирает (−) разницу между городом и кольцом. Для этого модель считается с этой группой, ' +
        'поставленной на значение кольца, и изменение усредняется по всем порядкам, в которых группы можно сбросить (значение Шепли). Так столбики вместе с «Прочим» точно складываются в наблюдаемую разницу.',
      chartEq: '57–59',
      budgetLead: (city, observed) => `${city}, поверхность в черте города минус кольцо, средние по площади: ${observed}.`,
      budgetSource: 'физическая модель UzHa',
      other: 'Прочее',
      otherTitle: 'Столбик «Прочее»',
      otherText:
        '«Прочее» — остаток: наблюдаемая разница минус сумма столбиков. Это бухгалтерский остаток, а не источник тепла и никогда не скрытое «тепло от людей». ' +
        'В нём всё, что модель не учла или посчитала неверно: нехватка данных, детали мельче пикселя, неидеальное фоновое кольцо, ошибка спутника.',
      otherEq: '63',
      otherNumbers: (city, other, observed, gap) =>
        `В ${locative(city)} «Прочее» ${other} из ${observed}` + (gap ? `; ${gap} из него — там, где модель расходится со спутником.` : '.'),
      addTitle: 'Почему части не складываются просто так',
      add:
        'Факторы влияют друг на друга: тень значит меньше, где земля и так влажная, а светлая крыша — под деревом. Если сбрасывать факторы по одному, числа не сложатся в итог; ' +
        'усреднение Шепли делит взаимодействия между факторами, и график складывается. Сценарии — отдельные расчёты: две меры на одних и тех же участках вместе дают меньше суммы своих результатов.',
      scenariosTitle: 'Результаты сценариев',
      scenarios:
        'Сценарий меняет одну вещь на всех подходящих участках, например альбедо крыш до 0,55, и пересчитывает модель с той же погодой. Результат дан дважды: на обработанных поверхностях ' +
        'и в среднем по всему городу. Второе число меньше, потому что большая часть города не затронута.',
    },
    method: {
      title: 'Метод и неопределённость',
      cv:
        'Все оценки — на данных, которых модель не видела. Город режется на блоки 2 км; модель обучается без пятой части блоков и проверяется на них, пять раз. Соседние участки похожи, ' +
        'поэтому случайное разбиение завысило бы оценку.',
      r2: 'R² — доля различий между участками, которую воспроизводит модель: 1 — идеально, 0 — не лучше среднего по городу.',
      main: (type, city) => `${city}: статистическая модель (${type})`,
      physics: (city) => `${city}: физическая модель`,
      hybrid: (city) => `${city}: физика с обученной поправкой`,
      skill: (r2, error) => `R² ${r2}, средняя ошибка ${error}`,
      skillSource: 'Отложенные блоки. Источник: конвейер UzHa (данные города и physics.json).',
      ranges: (low, high, replicates) =>
        `Диапазоны сценариев — разброс ${low}–${high}% по ${replicates} переподборам параметров физики на бутстреп-выборках блоков. Меняются только подобранные параметры; ` +
        'входные данные (альбедо, доли поверхностей, тепло от людей, погода ERA5) не варьируются, поэтому настоящая неопределённость шире показанных диапазонов.',
      rangesEq: '60–63',
      weakTitle: 'Где результаты надёжны меньше всего',
      weak: [
        'Одна погода на весь город: сетка ERA5 — 25 км, поэтому воздух меняется только с высотой и плотностью застройки.',
        'Кто что поливает — допущение: вся зелень в черте города считается политой.',
        'Материалы крыш и покрытий — классы из литературы, а не замеры каждой крыши; тепло от людей — оценка с шагом 1 км.',
        'В Узбекистане нет башен для измерения потоков, поэтому нагрев воздуха и испарение напрямую не проверены, только температура поверхности.',
        'Внутри одного типа поверхности модель меняется примерно вдвое меньше, чем Landsat: ей не хватает данных о материалах, поливе и воздухе на каждой улице.',
      ],
    },
    glossary: {
      title: 'Словарь',
      terms: [
        { term: 'Альбедо', text: 'Доля отражённого солнечного света, от 0 (всё поглощает) до 1 (всё отражает). Свежий асфальт около 0,05, белая крыша 0,6 и больше.' },
        { term: 'Излучательная способность', text: 'Насколько хорошо поверхность отдаёт тепло инфракрасным светом, от 0 до 1. У большинства природных и строительных поверхностей 0,9–0,98.' },
        { term: 'LST', text: 'Температура поверхности земли: температура самой поверхности, рассчитанная по инфракрасному излучению, которое принял спутник.' },
        { term: 'SUHI', text: 'Поверхностный городской остров тепла: LST города минус LST фона вокруг него.' },
        { term: 'Фактор открытости неба', text: 'Доля неба, которую видно из точки на земле, от 0 (закрытый двор) до 1 (открытое поле).' },
        { term: 'Явное тепло', text: 'Тепло, которое поверхность передаёт воздуху при контакте; оно нагревает воздух.' },
        { term: 'Скрытое тепло', text: 'Энергия, потраченная на испарение воды. Она охлаждает поверхность, не нагревая воздух.' },
        { term: 'Запас тепла', text: 'Тепло, которое крыши, стены и грунт набирают днём и отдают позже.' },
        { term: 'Антропогенное тепло', text: 'Тепло от людей: транспорт, здания, кондиционеры, промышленность.' },
        { term: 'Фоновое кольцо', text: 'Полоса земли вокруг черты города, с которой сравнивают город.' },
        { term: 'Остаток', text: 'Что остаётся после вычитания объяснённого моделью. Столбик «Прочее» — один из них.' },
        { term: 'Значение Шепли', text: 'Честный способ поделить итог между взаимодействующими факторами: эффект каждого, усреднённый по всем порядкам их добавления.' },
        { term: 'Контрфактический расчёт', text: 'То же место при той же погоде, но с одним изменением; посчитано моделью, а не наблюдалось.' },
      ],
    },
  },
);
