import { loadCountry } from '../data/country';
import { loadLandCover, loadNight, loadPhoto, loadPhysics, loadPlanUncertainty, loadSeb, loadTreeModel, loadValidation } from '../data/load';
import { loadStation } from '../data/station';
import { TOUR } from '../domain/tour';
import { solveCityPhysics } from './cityPhysics';
import { cityModel } from './models';

/** The cities the tour's map pages open, from their paths (`map/<id>`). */
const tourCities = [...new Set(TOUR.map((stop) => /^map\/([^/]+)$/.exec(stop.path)?.[1]).filter((id): id is string => Boolean(id)))];

const ignore = () => undefined;
let warmed = false;

/**
 * Starts, once, every load the tour's stops will need: the cities' models, their physics solved, the night grid, the
 * photo and land cover, the "what if" model, the method page's files. Each loader keeps its own promise, so the page
 * that needs it later finds it done and no stop waits on screen. Called once the first stop is up, so its own
 * page is not slowed.
 */
export function prewarmTour(): void {
  if (warmed) return;
  warmed = true;
  void loadCountry().catch(ignore);
  void loadPhysics().catch(ignore);
  for (const id of tourCities) {
    void cityModel(id)
      .then((model) => (model ? solveCityPhysics(model.detail) : null))
      .catch(ignore);
    for (const load of [loadNight, loadLandCover, loadPhoto, loadSeb, loadTreeModel]) void load(id).catch(ignore);
  }
  void loadPlanUncertainty().catch(ignore);
  void loadValidation().catch(ignore);
  void loadStation().catch(ignore);
}
