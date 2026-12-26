/** Everything we know about each test beyond reference_ranges.json. */
interface TestInfo {
  /** Names the labs use, compared without case or punctuation. */
  names: string[];
  /** Accepted unit -> factor that converts it to the reference unit. */
  units: Record<string, number>;
  /**
   * Widest range (reference unit) seen in a living patient, with a margin.
   * It only catches mislabelled units and typing errors. It is NOT a clinical range.
   * Where another unit gives small numbers, the minimum sits above its severe values
   * (creatinine in mg/dL, HbA1c in %).
   */
  possible: [min: number, max: number];
}

export const catalogue: Record<string, TestInfo> = {
  GLU: {
    names: ['GLU', 'Glucose', 'Glucose (fasting)'],
    units: { 'mmol/l': 1, 'mg/dl': 1 / 18.016 },
    possible: [0.3, 120],
  },
  K: {
    names: ['K', 'K+', 'Potassium'],
    units: { 'mmol/l': 1, 'meq/l': 1 },
    possible: [1, 14],
  },
  NA: {
    names: ['NA', 'NA+', 'Sodium'],
    units: { 'mmol/l': 1, 'meq/l': 1 },
    possible: [80, 220],
  },
  CREA: {
    names: ['CREA', 'CREAT', 'Creatinine'],
    units: { 'umol/l': 1, 'mg/dl': 88.42 },
    possible: [18, 5000],
  },
  HGB: {
    names: ['HGB', 'Haemoglobin', 'Hemoglobin'],
    units: { 'g/l': 1, 'g/dl': 10 },
    possible: [20, 270],
  },
  WBC: {
    names: ['WBC', 'White blood cell count', 'White Cell Count'],
    units: { '10^9/l': 1, 'k/ul': 1 },
    possible: [0, 1000],
  },
  PLT: {
    names: ['PLT', 'Platelets', 'Platelet Count'],
    units: { '10^9/l': 1, 'k/ul': 1 },
    possible: [0, 5000],
  },
  TSH: {
    names: ['TSH', 'Thyroid stimulating hormone'],
    units: { 'miu/l': 1, 'uiu/ml': 1 },
    possible: [0, 1000],
  },
  CRP: {
    names: ['CRP', 'C-reactive protein'],
    units: { 'mg/l': 1, 'mg/dl': 10 },
    possible: [0, 1000],
  },
  HBA1C: {
    names: ['HBA1C'],
    units: { 'mmol/mol': 1 },
    possible: [16, 250],
  },
};

const nameKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

const codeByName = new Map(
  Object.entries(catalogue).flatMap(([code, { names }]) =>
    names.map((name) => [nameKey(name), code]),
  ),
);

export const findTestCode = (name: string) => codeByName.get(nameKey(name));

/** Both Unicode micro signs become "u"; case and spaces are ignored. */
export const unitKey = (unit: string) =>
  unit
    .replace(/[\u00b5\u03bc]/g, 'u')
    .replace(/\s/g, '')
    .toLowerCase();
