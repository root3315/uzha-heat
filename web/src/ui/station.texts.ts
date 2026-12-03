import { texts } from '../i18n/locale';

/** The model's weather input against a ground station. */
export const STATION_TEXTS = texts(
  {
    title: 'Weather input against a ground station',
    intro: (name: string, id: string, elevation: number | null) =>
      `The physics model takes air temperature, humidity and wind from ERA5, one 25 km point for the whole city. Here ERA5 is set against what the ${name} weather station (WMO ${id}${elevation === null ? '' : `, ${elevation} m`}) measured at the same hours: at the Landsat overpasses the model is solved for, and over every summer hour 2023–2025.`,
    overpassAir: 'Air at the overpasses',
    overpassHumidity: 'Humidity at the overpasses',
    overpassWind: 'Wind at the overpasses',
    summerAir: 'Air, every summer hour',
    summerMax: 'Daily maximum of the air',
    row: (era5: string, station: string, bias: string, n: string) => `ERA5 ${era5}, station ${station}: ${bias} (${n})`,
    ms: 'm/s',
    points: 'points',
    reading: (bias: string, colder: boolean) =>
      colder
        ? `At the overpasses ERA5 is ${bias} colder than the station. This is part of why the calibration raises the air the surface exchanges heat with by about 4 K: the reanalysis itself starts too cold, and a station sees the city's own warmth that a 25 km box averages away.`
        : `At the overpasses ERA5 is ${bias} warmer than the station.`,
  },
  {
    title: 'Погода на входе против наземной станции',
    intro: (name, id, elevation) =>
      `Физическая модель берёт температуру воздуха, влажность и ветер из ERA5 — одна точка 25 км на весь город. Здесь ERA5 сверена с тем, что в те же часы измерила метеостанция ${name} (WMO ${id}${elevation === null ? '' : `, ${elevation} м`}): в моменты пролёта Landsat, для которых решается модель, и за каждый летний час 2023–2025.`,
    overpassAir: 'Воздух в моменты пролёта',
    overpassHumidity: 'Влажность в моменты пролёта',
    overpassWind: 'Ветер в моменты пролёта',
    summerAir: 'Воздух, каждый летний час',
    summerMax: 'Дневной максимум воздуха',
    row: (era5, station, bias, n) => `ERA5 ${era5}, станция ${station}: ${bias} (${n})`,
    ms: 'м/с',
    points: 'п.',
    reading: (bias, colder) =>
      colder
        ? `В моменты пролёта ERA5 холоднее станции на ${bias}. Отчасти поэтому калибровка поднимает воздух, с которым обменивается поверхность, примерно на 4 K: сам реанализ занижает температуру, а станция видит собственное тепло города, которое ячейка 25 км усредняет.`
        : `В моменты пролёта ERA5 теплее станции на ${bias}.`,
  },
);
