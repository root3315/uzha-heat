import type { FacilityType } from '../data/contract';
import { texts } from '../i18n/locale';

const NBSP = ' ';

export const EXPOSURE_TEXTS = texts(
  {
    title: 'Who is most exposed',
    hint: (people: string) => `${people} in the heat`,
    peopleCaption: (threshold: string, share: string) =>
      `on the hottest 10% of the city, where the surface reaches ${threshold} and more, inside the city line. That is ${share} of its residents.`,
    noPopulation: 'This city has no population data, so the people in the heat cannot be counted.',
    districtsTitle: 'Districts with the most people in the heat',
    districtShare: (share: string) => `${share} of residents`,
    noDistricts: 'The data has no district boundaries for this city, so there is no ranking by district.',
    facilitiesTitle: 'Schools, kindergartens, clinics and hospitals on the hottest cells',
    kinds: { school: 'Schools', kindergarten: 'Kindergartens', clinic: 'Clinics', hospital: 'Hospitals' } as Record<FacilityType, string>,
    ofTotal: (hot: string, total: string) => `${hot} of${NBSP}${total}`,
    noFacilities: 'None of the schools, kindergartens, clinics or hospitals inside the city line stands on the hottest cells.',
    hottestTitle: 'The hottest of them',
    show: (name: string) => `Show ${name} on the map`,
    heatCaveat: 'Heat here is the surface temperature on summer days from Landsat, not the air temperature, and not at night.',
  },
  {
    title: 'Кто больше всех в жаре',
    hint: (people) => `${people} в жаре`,
    peopleCaption: (threshold, share) =>
      `на самых горячих 10% города, где поверхность нагревается от ${threshold}, в черте города. Это ${share} его жителей.`,
    noPopulation: 'Для этого города нет данных о населении, поэтому людей в жаре не посчитать.',
    districtsTitle: 'Районы, где в жаре больше всего людей',
    districtShare: (share) => `${share} жителей`,
    noDistricts: 'Границ районов этого города в данных нет, поэтому разбивки по районам нет.',
    facilitiesTitle: 'Школы, детсады, поликлиники и больницы на самых горячих участках',
    kinds: { school: 'Школы', kindergarten: 'Детские сады', clinic: 'Поликлиники', hospital: 'Больницы' },
    ofTotal: (hot, total) => `${hot} из${NBSP}${total}`,
    noFacilities: 'Ни одна школа, детсад, поликлиника или больница в черте города не стоит на самых горячих участках.',
    hottestTitle: 'Самые горячие из них',
    show: (name) => `Показать на карте: ${name}`,
    heatCaveat: 'Жара здесь — температура поверхности летним днём по Landsat, а не воздуха и не ночью.',
  },
);
