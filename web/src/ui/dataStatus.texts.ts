import type { InputId, Status } from '../domain/dataStatus';
import { texts } from '../i18n/locale';

interface InputWords {
  name: string;
  /** Where it comes from, or for a missing one, what is missing and what that means here. */
  source: string;
}

/** What the numbers rest on: status labels and every input group (app spec, section 4). */
export const DATA_STATUS_TEXTS = texts<{
  title: string;
  coverage: (valid: string, cells: string, share: string, inside: string, ring: string, scenes: number, period: string) => string;
  cellNote: string;
  status: Record<Status, string>;
  statusNote: Record<Status, string>;
  inputs: Record<InputId, InputWords>;
  physicsMissing: string;
}>(
  {
    title: 'What the numbers rest on',
    coverage: (valid, cells, share, inside, ring, scenes, period) =>
      `${valid} of ${cells} cells have a surface temperature (${share}): ${inside} inside the city line, ${ring} in the ring. ` +
      `Each is the median of ${scenes} clear Landsat scenes, ${period}.`,
    cellNote: 'A cell is 200 × 200 m; Landsat sees 100 m thermal pixels, so nothing finer than that is claimed.',
    status: { observed: 'Observed', derived: 'Derived', modelled: 'Modelled', estimated: 'Estimated', missing: 'Missing' },
    statusNote: {
      observed: 'measured by a satellite or sensor',
      derived: 'computed from observations by a fixed formula',
      modelled: 'produced by a model',
      estimated: 'a proxy or assumption, use with care',
      missing: 'not available here; nothing is drawn in its place',
    },
    inputs: {
      lst: { name: 'Surface temperature, day', source: 'Landsat 8/9 Collection 2 Level-2, cloud-masked' },
      night: { name: 'Surface temperature, night', source: 'MODIS MOD11A1/MYD11A1 at 1 km' },
      weather: { name: 'Weather at the overpass', source: 'ERA5 reanalysis via Open-Meteo, one point for the city' },
      greenery: { name: 'Greenery (NDVI)', source: 'Sentinel-2 L2A, summer median' },
      albedo: { name: 'Albedo', source: 'Sentinel-2, Liang (2001) broadband formula' },
      landCover: { name: 'Trees, built-up, bare ground', source: 'ESA WorldCover 2021, 10 m' },
      buildings: { name: 'Buildings and heights', source: 'OpenStreetMap, Microsoft footprints, GHSL' },
      roads: { name: 'Roads and their width', source: 'OpenStreetMap' },
      terrain: { name: 'Elevation', source: 'Copernicus DEM GLO-30' },
      water: { name: 'Water bodies', source: 'ESA WorldCover, OpenStreetMap rivers and canals' },
      fluxes: { name: 'Energy balance (Rn, H, LE, storage)', source: 'our physics model, calibrated on Landsat' },
      contributions: { name: 'Factor contributions', source: 'statistical model (SHAP) and physics (Shapley)' },
      humanHeat: { name: 'Human-made heat', source: 'AH4GUC global grid at 1 km, spread by building volume' },
      population: { name: 'Population', source: 'WorldPop, a model rather than a census' },
      watering: { name: 'Which greenery is watered', source: 'assumed: all greenery inside the city, fields with NDVI > 0.45 outside' },
      aerosols: { name: 'Aerosols', source: 'no radiative link for this city; their effect stays inside the ERA5 sunlight' },
      materials: { name: 'Roof and paving materials', source: 'not mapped; literature values per surface type are used' },
      streetAir: { name: 'Air temperature street by street', source: 'no station network; one reanalysis value corrected by height' },
    },
    physicsMissing: 'Physics is not published for this city, so its outputs are missing here.',
  },
  {
    title: 'На чём держатся цифры',
    coverage: (valid, cells, share, inside, ring, scenes, period) =>
      `У ${valid} из ${cells} участков есть температура поверхности (${share}): ${inside} в черте города, ${ring} в кольце. ` +
      `Каждая — медиана ${scenes} безоблачных снимков Landsat, ${period}.`,
    cellNote: 'Участок — 200 × 200 м; тепловой пиксель Landsat — 100 м, мельче этого карта ничего не утверждает.',
    status: { observed: 'Наблюдение', derived: 'Вычислено', modelled: 'Модель', estimated: 'Оценка', missing: 'Нет данных' },
    statusNote: {
      observed: 'измерено спутником или прибором',
      derived: 'посчитано из наблюдений по формуле',
      modelled: 'результат модели',
      estimated: 'косвенная оценка или допущение, с осторожностью',
      missing: 'здесь нет; вместо этого ничего не рисуется',
    },
    inputs: {
      lst: { name: 'Температура поверхности днём', source: 'Landsat 8/9 Collection 2 Level-2, без облаков' },
      night: { name: 'Температура поверхности ночью', source: 'MODIS MOD11A1/MYD11A1, 1 км' },
      weather: { name: 'Погода в момент съёмки', source: 'реанализ ERA5 через Open-Meteo, одна точка на город' },
      greenery: { name: 'Зелень (NDVI)', source: 'Sentinel-2 L2A, летняя медиана' },
      albedo: { name: 'Альбедо', source: 'Sentinel-2, формула Liang (2001)' },
      landCover: { name: 'Деревья, застройка, грунт', source: 'ESA WorldCover 2021, 10 м' },
      buildings: { name: 'Здания и их высота', source: 'OpenStreetMap, контуры Microsoft, GHSL' },
      roads: { name: 'Дороги и их ширина', source: 'OpenStreetMap' },
      terrain: { name: 'Высота рельефа', source: 'Copernicus DEM GLO-30' },
      water: { name: 'Водоёмы', source: 'ESA WorldCover, реки и каналы OpenStreetMap' },
      fluxes: { name: 'Энергобаланс (Rn, H, LE, накопление)', source: 'наша физическая модель, откалибрована по Landsat' },
      contributions: { name: 'Вклады факторов', source: 'статистическая модель (SHAP) и физика (Шепли)' },
      humanHeat: { name: 'Антропогенное тепло', source: 'глобальная сетка AH4GUC, 1 км, разнесена по объёму зданий' },
      population: { name: 'Население', source: 'WorldPop — модель, а не перепись' },
      watering: { name: 'Какая зелень поливается', source: 'допущение: вся зелень в городе, за чертой — поля с NDVI > 0,45' },
      aerosols: { name: 'Аэрозоли', source: 'радиационной связи для города нет; их влияние сидит внутри солнечной радиации ERA5' },
      materials: { name: 'Материалы крыш и покрытий', source: 'не картированы; берутся табличные значения по типу поверхности' },
      streetAir: { name: 'Температура воздуха по улицам', source: 'сети станций нет; одно значение реанализа, поправленное на высоту' },
    },
    physicsMissing: 'Физика для этого города не опубликована, поэтому её выходов здесь нет.',
  },
);
