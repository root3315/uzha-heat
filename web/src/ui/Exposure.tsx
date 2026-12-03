import { memo, useMemo, useState, type ReactNode } from 'react';
import type { LonLat } from '../data/contract';
import type { CityModel } from '../domain/cityModel';
import { districtName } from '../domain/dataTexts';
import { exposure } from '../domain/exposure';
import { facilityTitle, formatPeople, peopleFigure, peopleInHeat, peopleNoun, populationCaveat } from '../domain/people';
import { EXPOSURE_TEXTS } from './exposure.texts';
import { FacilityIcon } from './icons';
import { useFormats, useLocale } from './locale';

/** "323 thousand people live" / "323 тыс. человек живут": the verb agrees with the rounded figure. */
const PEOPLE_LIVE = { en: ['person lives', 'people live'], ru: ['человек живёт', 'человека живут', 'человек живут'] } as const;

interface ExposureProps {
  model: CityModel;
  /** Opens a place on the map; without it (the report) the rows are plain text. */
  onPick?: (point: LonLat) => void;
}

const exposures = new WeakMap<CityModel, ReturnType<typeof exposure>>();

/** The city's exposure, worked out once per city: the panel may ask for it ahead, while the page is idle. */
export function exposureOf(model: CityModel): ReturnType<typeof exposure> {
  let found = exposures.get(model);
  if (!found) {
    found = exposure(model.detail, model.inside, model.source.cellAt);
    exposures.set(model, found);
  }
  return found;
}

/** A list row: a button that opens the place on the map, or plain text where there is no map. */
function Row({ point, label, onPick, children }: { point: LonLat; label: string; onPick?: (point: LonLat) => void; children: ReactNode }) {
  if (!onPick) return <div className="exposure__row">{children}</div>;
  return (
    <button type="button" className="exposure__row exposure__row--button" title={label} onClick={() => onPick(point)}>
      {children}
    </button>
  );
}

/** People, districts and facilities on the city's hottest tenth; facilities and districts open on the map. */
export function ExposureBody({ model, onPick }: ExposureProps) {
  const { detail } = model;
  const locale = useLocale();
  const t = EXPOSURE_TEXTS[locale];
  const { formatTemp, formatDeg, formatPercent, formatNumber } = useFormats();
  const { people, districts, facilities } = exposureOf(model);
  const top = districts[0]?.people ?? 1;
  const anyHot = facilities.counts.some((c) => c.hot > 0);

  return (
    <div className="exposure">
      {people ? (
        <p className="exposure__figure">
          <span className="exposure__value">{peopleFigure(people.people, locale)}</span>{' '}
          {peopleNoun(people.people, PEOPLE_LIVE, locale)} {t.peopleCaption(formatTemp(detail.stats.lstP90, 0), formatPercent(people.people / (people.total || 1)))}
        </p>
      ) : (
        <p className="exposure__note">{t.noPopulation}</p>
      )}

      {people && detail.districts.length === 0 && <p className="exposure__note">{t.noDistricts}</p>}
      {districts.length > 0 && (
        <>
          <h3 className="exposure__subtitle">{t.districtsTitle}</h3>
          <ol className="exposure__list">
            {districts.map((d, i) => {
              const name = districtName(d.name, locale);
              return (
                <li key={d.name}>
                  <Row point={d.point} label={t.show(name)} onPick={onPick}>
                    <span className="exposure__rank num">{i + 1}</span>
                    <span className="exposure__name">
                      {name}
                      <span className="exposure__bar" aria-hidden="true">
                        <span style={{ width: `${(d.people / top) * 100}%` }} />
                      </span>
                    </span>
                    <span className="exposure__value-small num">
                      {peopleFigure(d.people, locale)}
                      <small>{t.districtShare(formatPercent(d.people / (d.residents || 1)))}</small>
                    </span>
                  </Row>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <h3 className="exposure__subtitle">{t.facilitiesTitle}</h3>
      {anyHot ? (
        <ul className="rest__list exposure__kinds">
          {facilities.counts.map((c) => (
            <li key={c.type}>
              <FacilityIcon type={c.type} size={18} />
              <span className="rest__label">{t.kinds[c.type]}</span>
              <span className="num">{t.ofTotal(formatNumber(c.hot, 0), formatNumber(c.total, 0))}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="exposure__note">{t.noFacilities}</p>
      )}
      {facilities.hottest.length > 0 && (
        <>
          <h3 className="exposure__subtitle">{t.hottestTitle}</h3>
          <ol className="exposure__list">
            {facilities.hottest.map(({ facility, lst }) => {
              const title = facilityTitle(facility, locale);
              return (
                <li key={`${facility.lon},${facility.lat}`}>
                  <Row point={[facility.lon, facility.lat]} label={t.show(title)} onPick={onPick}>
                    <FacilityIcon type={facility.type} size={18} />
                    <span className="exposure__name">{title}</span>
                    <span className="exposure__value-small num num--hot">{formatDeg(lst)}</span>
                  </Row>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <p className="whatif__caveat">
        {detail.population ? `${populationCaveat(detail.population.year, locale)} ` : ''}
        {t.heatCaveat}
      </p>
    </div>
  );
}

/** The city view's "who is most exposed": folded under its headline figure, opened on demand. */
export const ExposureBlock = memo(function ExposureBlock(props: ExposureProps) {
  const [open, setOpen] = useState(false);
  const locale = useLocale();
  const t = EXPOSURE_TEXTS[locale];
  const { detail, inside } = props.model;
  const inHeat = useMemo(() => peopleInHeat(detail, inside), [detail, inside]);
  return (
    <details className="whatif exposure-block" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="whatif__summary">
        <span className="whatif__title">{t.title}</span>
        <span className="whatif__hint">
          {inHeat ? t.hint(formatPeople(inHeat.people, locale)) : ''}
          <svg className="whatif__chevron" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M2 3.5 5 6.5 8 3.5" />
          </svg>
        </span>
      </summary>
      {open && (
        <div className="whatif__body">
          <ExposureBody {...props} />
        </div>
      )}
    </details>
  );
});
