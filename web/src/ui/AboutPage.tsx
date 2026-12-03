import type { MouseEvent, ReactNode } from 'react';
import type { CitySummary } from '../data/contract';
import { loadPhysics } from '../data/load';
import type { CityPhysics, Physics } from '../data/physics';
import type { CityModel } from '../domain/cityModel';
import { cityName, periodText } from '../domain/dataTexts';
import { formatWatts } from '../domain/energy';
import type { HeatIsland } from '../domain/heatIsland';
import { budgetRows } from '../domain/physics';
import { ABOUT_TEXTS, ABOUT_URLS, TREND_FACTS, type Mechanism, type SourcedFact } from './AboutPage.texts';
import { scrollToId, useAsync } from './hooks';
import { PROBLEM_FACTS } from './landing/problem.texts';
import { Link } from './Link';
import { useFormats, useLocale, useTexts } from './locale';
import { cameFrom, toolHref } from './routing';

type AboutTexts = (typeof ABOUT_TEXTS)['en'];

const SECTIONS = ['problem', 'trend', 'island', 'surface', 'why', 'does', 'read', 'method', 'glossary'] as const;
type SectionId = (typeof SECTIONS)[number];
const anchor = (id: SectionId) => `about-${id}`;

/** The physics of the open city, or of the first city that has it; null while loading or when no city has it. */
function physicsFor(physics: Physics, cityId: string, cities: readonly CitySummary[]): { city: CitySummary; physics: CityPhysics } | null {
  const own = cities.find((c) => c.id === cityId);
  if (own && physics[own.id]) return { city: own, physics: physics[own.id] as CityPhysics };
  const other = cities.find((c) => physics[c.id]);
  return other ? { city: other, physics: physics[other.id] as CityPhysics } : null;
}

/** Small print after a sentence: where it sits in the team's theory notes. */
function Eq({ numbers }: { numbers: string }) {
  const t = useTexts(ABOUT_TEXTS);
  return <small className="about__eq">{t.eq(numbers)}</small>;
}

function Source({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a className="text-link" href={url} target="_blank" rel="noopener">
      {children}&nbsp;↗
    </a>
  );
}

function Part({ id, title, children }: { id: SectionId; title: string; children: ReactNode }) {
  return (
    <section id={anchor(id)} aria-labelledby={`${anchor(id)}-title`} className="about__part">
      <h2 id={`${anchor(id)}-title`} className="method__subtitle">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Facts({ facts }: { facts: readonly SourcedFact[] }) {
  return (
    <dl className="method__factors about__prose about__facts">
      {facts.map((fact) => (
        <div key={fact.url + fact.figure}>
          <dt>{fact.figure}</dt>
          <dd>
            {fact.text} <Source url={fact.url}>{fact.source}</Source>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Mechanisms({ items, extra }: { items: readonly Mechanism[]; extra?: Partial<Record<string, string>> }) {
  return (
    <dl className="method__factors about__prose">
      {items.map((item) => (
        <div key={item.name}>
          <dt>{item.name}</dt>
          <dd>
            {item.text}
            {extra?.[item.name] ?? ''} <Eq numbers={item.eq} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A line across the city: the surface temperature sits higher over the city than over the ring, and SUHI is the step. */
function IslandPicture({ island, city }: { island: HeatIsland | null; city: string }) {
  const t = useTexts(ABOUT_TEXTS).island;
  const { formatDeg, formatDegSigned } = useFormats();
  const buildings = [
    [92, 22],
    [110, 34],
    [124, 18],
    [140, 40],
    [158, 28],
    [176, 44],
    [196, 30],
    [212, 38],
    [230, 24],
    [246, 32],
    [262, 20],
  ] as const;
  return (
    <figure className="about__figure">
      <svg viewBox="0 0 360 186" role="img" aria-label={t.figure(city)}>
        <path className="about__ground" d="M0 150 H360" />
        {buildings.map(([x, h]) => (
          <rect key={x} className="about__building" x={x} y={150 - h} width={14} height={h} />
        ))}
        {[18, 44, 300, 330].map((x) => (
          <circle key={x} className="about__tree" cx={x} cy={140} r={9} />
        ))}
        <path className="about__ref" d="M70 102 H290" />
        <path className="about__curve" d="M0 102 H58 C78 102 78 62 98 62 H262 C282 62 282 102 302 102 H360" />
        <path className="about__step" d="M180 98 V68 M176 72 L180 66 L184 72" />
        {island && (
          <>
            <text className="about__label about__label--strong" x={188} y={88}>
              SUHI {formatDegSigned(island.intensity)}
            </text>
            <text className="about__label" x={180} y={52} textAnchor="middle">
              {formatDeg(island.inside)}
            </text>
            <text className="about__label" x={8} y={94}>
              {formatDeg(island.outside)}
            </text>
          </>
        )}
        <text className="about__label" x={30} y={174} textAnchor="middle">
          {t.ring}
        </text>
        <text className="about__label" x={180} y={174} textAnchor="middle">
          {t.city}
        </text>
        <text className="about__label" x={330} y={174} textAnchor="middle">
          {t.ring}
        </text>
      </svg>
      <figcaption>{t.figure(city)}</figcaption>
    </figure>
  );
}

function Contents({ t }: { t: AboutTexts }) {
  const titles: Record<SectionId, string> = {
    problem: t.problem.title,
    trend: t.trend.title,
    island: t.island.title,
    surface: t.surface.title,
    why: t.why.title,
    does: t.does.title,
    read: t.read.title,
    method: t.method.title,
    glossary: t.glossary.title,
  };
  const jump = (id: SectionId) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    scrollToId(anchor(id));
  };
  return (
    <nav className="about__contents" aria-label={t.contents}>
      <ol>
        {SECTIONS.map((id) => (
          <li key={id}>
            <a href={`#${anchor(id)}`} onClick={jump(id)}>
              {titles[id]}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Back to the map: the same view the reader left when the page was opened from it, otherwise the city's map. */
function BackToMap({ cityId, label }: { cityId: string; label: string }) {
  const back = (event: MouseEvent<HTMLAnchorElement>) => {
    if (cameFrom()?.view !== 'tool') return;
    event.preventDefault();
    window.history.back();
  };
  return (
    <Link className="text-link" href={toolHref(cityId)} onClick={back}>
      {label}
    </Link>
  );
}

/** What the project is about, for reading: the problem, the physics in plain words, what to trust. Numbers come from the data. */
export function AboutPage({ model, cities }: { model: CityModel; cities: readonly CitySummary[] }) {
  const locale = useLocale();
  const t = useTexts(ABOUT_TEXTS);
  const problemFacts = useTexts(PROBLEM_FACTS);
  const trendFacts = useTexts(TREND_FACTS);
  const { formatDeg, formatDegSigned, formatNumber } = useFormats();
  const { detail, island } = model;
  const { city, period } = detail;
  const name = cityName(city, locale);
  const loaded = useAsync(loadPhysics, []);
  const physicsData = loaded.status === 'ready' ? loaded.data : {};
  const found = physicsFor(physicsData, city.id, cities);
  const physicsName = found ? cityName(found.city, locale) : '';
  const budget = found?.physics.budget ?? null;
  const fluxes = found?.physics.fluxes ?? null;
  const skill = found?.physics.skill ?? null;
  const overpass = city.weather?.overpass;
  const physicsNames = cities.filter((c) => physicsData[c.id]).map((c) => cityName(c, locale));

  return (
    <main className="method about">
      <h1 className="method__title">{t.title}</h1>
      <p className="method__lead">
        {t.lead} <BackToMap cityId={city.id} label={t.back} />
      </p>
      <Contents t={t} />

      <Part id="problem" title={t.problem.title}>
        <p>
          {t.problem.text} <Source url={ABOUT_URLS.worldBank}>{t.problem.source}</Source>
        </p>
        <p>{t.problem.factsLead}</p>
        <Facts facts={problemFacts} />
      </Part>

      <Part id="trend" title={t.trend.title}>
        <Facts facts={trendFacts} />
        <p>{t.trend.note}</p>
      </Part>

      <Part id="island" title={t.island.title}>
        <p>{t.island.text}</p>
        <p className="about__formula">
          <code>{t.island.formula}</code> <Eq numbers="1–2" />
        </p>
        <p>{t.island.reference}</p>
        <IslandPicture island={island} city={name} />
        {island && (
          <p>
            {t.island.numbers(
              name,
              periodText(period.label, locale),
              period.lstScenes,
              formatDeg(island.inside),
              formatDeg(island.outside),
              formatDegSigned(island.intensity),
            )}
            {budget && found?.city.id === city.id && t.island.mean(formatDegSigned(budget.observed, 2))}{' '}
            <Source url={ABOUT_URLS.landsat}>{t.island.source}</Source>
          </p>
        )}
      </Part>

      <Part id="surface" title={t.surface.title}>
        <p>{t.surface.text}</p>
        {overpass && island && (
          <p>
            {t.surface.numbers(name, overpass.localHour, overpass.days, formatDeg(overpass.airC), formatDeg(island.inside))}{' '}
            <Source url={ABOUT_URLS.era5}>{t.surface.sources}</Source>
          </p>
        )}
        <p>{t.surface.after}</p>
      </Part>

      <Part id="why" title={t.why.title}>
        <p>
          {t.why.lead} <Eq numbers={t.why.leadEq} />
        </p>
        <h3 className="about__minor">{t.why.day}</h3>
        <Mechanisms items={t.why.dayItems} />
        <h3 className="about__minor">{t.why.night}</h3>
        <Mechanisms items={t.why.nightItems} />
        <p>{t.why.nightNote}</p>
        <h3 className="about__minor">{t.why.also}</h3>
        <Mechanisms
          items={[t.why.water, t.why.human]}
          extra={
            fluxes
              ? {
                  [t.why.human.name]: t.why.humanNumbers(
                    physicsName,
                    formatWatts(fluxes.inside.qf, locale),
                    formatWatts(fluxes.ring.qf, locale),
                    formatWatts(fluxes.inside.rn, locale),
                  ),
                }
              : undefined
          }
        />
      </Part>

      <Part id="does" title={t.does.title}>
        <p>{t.does.lead}</p>
        <ul className="method__limits">
          {t.does.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>
          <Eq numbers={t.does.itemsEq} />
        </p>
        <h3 className="about__minor">{t.does.notTitle}</h3>
        <ul className="method__limits">
          {t.does.not.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        {physicsNames.length > 0 && <p>{t.does.physicsCities(physicsNames.join(', '))}</p>}
      </Part>

      <Part id="read" title={t.read.title}>
        <h3 className="about__minor">{t.read.chartTitle}</h3>
        <p>
          {t.read.chart} <Eq numbers={t.read.chartEq} />
        </p>
        {budget && (
          <>
            <p>{t.read.budgetLead(physicsName, formatDegSigned(budget.observed, 2))}</p>
            <dl className="method__factors">
              {budgetRows(budget, locale).map((row) => (
                <div key={row.id}>
                  <dt>{row.label}</dt>
                  <dd>{formatDegSigned(row.contribution, 2)}</dd>
                </div>
              ))}
              <div>
                <dt>{t.read.other}</dt>
                <dd>{formatDegSigned(budget.other, 2)}</dd>
              </div>
            </dl>
            <p className="about__source">{t.read.budgetSource}</p>
          </>
        )}
        <h3 className="about__minor">{t.read.otherTitle}</h3>
        <p>
          {t.read.otherText} <Eq numbers={t.read.otherEq} />
        </p>
        {budget && (
          <p>
            {t.read.otherNumbers(
              physicsName,
              formatDegSigned(budget.other, 2),
              formatDegSigned(budget.observed, 2),
              budget.modelGap === null ? null : formatDegSigned(budget.modelGap, 2),
            )}
          </p>
        )}
        <h3 className="about__minor">{t.read.addTitle}</h3>
        <p>{t.read.add}</p>
        <h3 className="about__minor">{t.read.scenariosTitle}</h3>
        <p>{t.read.scenarios}</p>
      </Part>

      <Part id="method" title={t.method.title}>
        <p>{t.method.cv}</p>
        <p>{t.method.r2}</p>
        <dl className="method__factors">
          <div>
            <dt>{t.method.main(detail.model.type, name)}</dt>
            <dd>{t.method.skill(formatNumber(detail.model.r2Cv, 2), formatDeg(detail.model.maeCv))}</dd>
          </div>
          {skill && (
            <div>
              <dt>{t.method.physics(physicsName)}</dt>
              <dd>{t.method.skill(formatNumber(skill.physics.r2, 2), formatDeg(skill.physics.mae))}</dd>
            </div>
          )}
          {skill?.hybrid && (
            <div>
              <dt>{t.method.hybrid(physicsName)}</dt>
              <dd>{t.method.skill(formatNumber(skill.hybrid.r2, 2), formatDeg(skill.hybrid.mae))}</dd>
            </div>
          )}
        </dl>
        <p className="about__source">{t.method.skillSource}</p>
        {found?.physics.replicates && (
          <p>
            {t.method.ranges(found.physics.interval?.[0] ?? 5, found.physics.interval?.[1] ?? 95, found.physics.replicates)} <Eq numbers={t.method.rangesEq} />
          </p>
        )}
        <h3 className="about__minor">{t.method.weakTitle}</h3>
        <ul className="method__limits">
          {t.method.weak.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Part>

      <Part id="glossary" title={t.glossary.title}>
        <dl className="method__factors about__prose">
          {t.glossary.terms.map(({ term, text }) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </Part>

      <p className="method__lead">
        <BackToMap cityId={city.id} label={t.back} />
      </p>
    </main>
  );
}
