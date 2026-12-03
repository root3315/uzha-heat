import { advise, cityAnswer, dominantFor, isNegligible, placeAnswer, restOfCauses, unexplainedPart, type Advice } from '../domain/answers';
import { ANSWER_TEXTS } from '../domain/answers.texts';
import { causeLabel, causeWords } from '../domain/causes';
import type { CityModel } from '../domain/cityModel';
import { cityName } from '../domain/dataTexts';
import { cellFluxes, energyView, meanFluxes, type EnergyView } from '../domain/energy';
import { groupsPresent, keepContributions, type FactorGroupId } from '../domain/factorGroups';
import { formats } from '../domain/format';
import { heatIslandIntensity, type HeatIsland } from '../domain/heatIsland';
import { GROUP_TEXTS } from '../domain/small.texts';
import type { IslandStat } from '../domain/stats';
import { capitalize, type Phrase } from '../domain/phrase';
import { hottestTenth, type PlaceProfile } from '../domain/places';
import { siteNote, siteTitle, type Site } from '../domain/sites';
import type { Locale } from '../i18n/locale';
import { PANEL_TEXTS } from './ui.texts';

export interface CauseRow {
  key: string;
  label: string;
  value: number;
}

export interface PanelContent {
  title: string;
  /** The whole city: its name is already on the switcher above, so the title stays for screen readers only. */
  isCity: boolean;
  answer: Phrase;
  figure: number;
  figureCaption: string;
  /** City mean, marked on the ramp next to a single place. */
  meanMark: number | null;
  cause: (CauseRow & { note: string }) | null;
  rest: { summary: string; rows: CauseRow[] } | null;
  /** What the causes leave of the difference from the city mean, so the numbers add up; null when it rounds to nothing. */
  unexplained: { label: string; value: number } | null;
  advice: Advice;
  /**
   * Where the sunlight goes: the picked cell, or the hottest tenth for the city. Null without energy data.
   * `estimateTitle` names it where the city's physics model is not published: there it is only the simple balance.
   */
  energy: { title: string; estimateTitle: string; view: EnergyView } | null;
  /** The picked cell for "what if"; null for the whole city and on an airfield or a rail yard. */
  whatIfCell: number | null;
  /** The city's heat island by the chosen statistic; null for a place and for a city without an outline. */
  island: HeatIsland | null;
  stat: IslandStat;
  /** The statistical factor groups present, which the reader can leave out. */
  causeGroups: { id: FactorGroupId; label: string }[];
  /** Groups the reader left out and what they carried here, °C, now counted as not explained; null when none is. */
  leftOut: { labels: string[]; value: number } | null;
}

/** The reader's analysis choices the panel follows (app-spec 5, 8). */
export interface PanelOptions {
  stat: IslandStat;
  /** Factor groups left out of the attribution. */
  excluded: ReadonlySet<string>;
}

const DEFAULT_OPTIONS: PanelOptions = { stat: 'median', excluded: new Set() };

/**
 * Everything the panel says, for the whole city (`place` null) or one picked place.
 * On an airfield or a rail yard the place is named for what it is, and no street measure is offered.
 */
export function panelContent(
  model: CityModel,
  place: PlaceProfile | null,
  placeTitle: string,
  site: Site | null,
  locale: Locale,
  { stat, excluded }: PanelOptions = DEFAULT_OPTIONS,
): PanelContent {
  const t = PANEL_TEXTS[locale];
  const { formatTemp, formatFactorValue } = formats(locale);
  const { detail } = model;
  const { stats, features } = detail;
  const whole = place ?? model.hotspot;
  // Groups left out: their contributions leave the list and join what the model does not explain, so the sum holds.
  const { kept, left, leftGroups } = keepContributions(whole.contributions, excluded);
  const subject: PlaceProfile = { ...whole, contributions: kept };
  const island = model.island && stat === 'mean' ? heatIslandIntensity(detail.cells.lst, model.inside, 'mean') : model.island;
  const featureByKey = new Map(features.map((f) => [f.key, f]));
  const wordsFor = (key: string) => causeWords(featureByKey.get(key) ?? { key, label: key, unit: '' }, locale);

  const dominant = dominantFor(subject, stats.lstMean);
  let cause: PanelContent['cause'] = null;
  let rest: PanelContent['rest'] = null;
  if (dominant) {
    const [key, value] = dominant;
    const feature = featureByKey.get(key);
    const words = wordsFor(key);
    const here = words.measure(subject.values[key] ?? Number.NaN);
    const cityMean = model.cityMeans[key];
    const note = (place ? here : t.inHottestTenth(here)) + (feature && cityMean !== undefined ? t.cityMean(formatFactorValue(feature, cityMean)) : '');
    cause = { key, value, label: capitalize(value >= 0 ? words.heats : words.cools), note };
    const others = Object.entries(subject.contributions)
      .filter(([k, v]) => k !== key && !isNegligible(v))
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .map(([k, v]) => ({ key: k, value: v, label: causeLabel(wordsFor(k), v) }));
    if (others.length) rest = { summary: restOfCauses(subject.contributions, key, locale).summary, rows: others };
  }

  const remainder = unexplainedPart(subject, stats.lstMean);
  const unexplained = (cause || leftGroups.length > 0) && !isNegligible(remainder) ? { label: ANSWER_TEXTS[locale].unexplained, value: remainder } : null;

  const fluxes = place?.cell !== undefined ? cellFluxes(detail, place.cell) : meanFluxes(detail, hottestTenth(detail, model.inside));
  const energy = energyView(detail, fluxes, subject.values, locale);

  return {
    title: place ? (site ? siteTitle(site, locale) : placeTitle) : cityName(detail.city, locale),
    isCity: place === null,
    answer: place ? placeAnswer(subject, stats.lstMean, features, locale) : cityAnswer(detail, { ...model.facts, island }, locale),
    figure: place ? place.lst : stats.lstMean,
    figureCaption: place ? t.figureHere(formatTemp(stats.lstMean)) : t.figureCity(formatTemp(stats.lstMin, 0), formatTemp(stats.lstMax, 0)),
    meanMark: place ? stats.lstMean : null,
    cause,
    rest,
    unexplained,
    advice: place && site ? { kind: 'none', text: [siteNote(site, locale)] } : advise(detail, whole, model.cityMeans, locale),
    energy: energy && { title: place ? t.energyPlace : t.energyHot, estimateTitle: place ? t.estimatePlace : t.estimateHot, view: energy },
    whatIfCell: place?.cell !== undefined && !site ? place.cell : null,
    island: place ? null : island,
    stat,
    causeGroups: groupsPresent(Object.keys(whole.contributions)).map((id) => ({ id, label: GROUP_TEXTS[locale][id] })),
    leftOut: leftGroups.length ? { labels: leftGroups.map((id) => GROUP_TEXTS[locale][id]), value: left } : null,
  };
}
