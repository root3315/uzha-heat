import { texts } from '../i18n/locale';

/** The physics model against the satellite (theory Eq. 62). */
export const MODEL_CHECK_TEXTS = texts(
  {
    xAxis: 'Landsat surface, °C',
    yAxis: 'Physics model, °C',
    alt: (r2: string, mae: string) => `Physics model against Landsat for every cell of the city: R² ${r2}, mean error ${mae}`,
    heldOut: 'On held-out 2 km blocks (the honest score)',
    allCells: (n: string, total: string) => `${n} of ${total} cells, final fit, solved in this browser`,
    agree: (params: string | null) =>
      `The two come from different runs and agree: a model with ${params ?? 'a few'} fitted parameters barely overfits, so its in-sample and held-out scores are the same.`,
    leftOut: 'Cells whose energy balance did not close are left out.',
    stats: (r2: string, mae: string, bias: string) => `R² ${r2} · mean error ${mae} · bias ${bias}`,
    note: 'Each square counts the cells with that pair of temperatures, darker for more. On the diagonal the model equals the satellite. Bias is model minus satellite.',
    computing: 'Solving the physics for every cell…',
    failed: 'The physics did not solve in this browser.',
  },
  {
    xAxis: 'Поверхность по Landsat, °C',
    yAxis: 'Физическая модель, °C',
    alt: (r2, mae) => `Физическая модель против Landsat по всем участкам города: R² ${r2}, средняя ошибка ${mae}`,
    heldOut: 'На отложенных блоках 2 км (честная оценка)',
    allCells: (n, total) => `${n} из ${total} участков, итоговая подгонка, решено в этом браузере`,
    agree: (params) =>
      `Это два разных расчёта, и они совпадают: модель с ${params ?? 'несколькими'} подогнанными параметрами почти не переобучается, поэтому оценка на своих данных и на отложенных одинакова.`,
    leftOut: 'Участки, где баланс энергии не сошёлся, не учтены.',
    stats: (r2, mae, bias) => `R² ${r2} · средняя ошибка ${mae} · смещение ${bias}`,
    note: 'Каждый квадрат — сколько участков с такой парой температур, темнее — больше. На диагонали модель совпадает со спутником. Смещение — модель минус спутник.',
    computing: 'Решаем физику для каждого участка…',
    failed: 'Физика не решилась в этом браузере.',
  },
);
