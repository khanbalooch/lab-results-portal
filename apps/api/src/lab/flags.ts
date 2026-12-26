import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { catalogue, unitKey } from './catalogue.js';

export const FLAGS = ['normal', 'abnormal', 'critical'] as const;
export type Flag = (typeof FLAGS)[number];
export type Comparator = '' | '<' | '<=' | '>' | '>=';

const limits = z.object({
  low: z.number().nullable(),
  high: z.number().nullable(),
});
const rangeSchema = z.object({
  test_code: z.string(),
  test_name: z.string(),
  unit: z.string(),
  normal: limits,
  critical: limits,
});
export type ReferenceRange = z.infer<typeof rangeSchema>;
export type ReferenceRanges = Map<string, ReferenceRange>;
export const REFERENCE_RANGES = Symbol('REFERENCE_RANGES');

/** Throws, and so stops the API from starting, if the file cannot be trusted. */
export function loadReferenceRanges(path: string): ReferenceRanges {
  const { tests } = z
    .object({ tests: z.array(rangeSchema).min(1) })
    .parse(JSON.parse(readFileSync(path, 'utf8')));
  for (const { test_code, unit } of tests) {
    if (catalogue[test_code]?.units[unitKey(unit)] !== 1) {
      throw new Error(
        `Reference range for ${test_code} uses ${unit}, which does not match the unit table.`,
      );
    }
  }
  return new Map(tests.map((test) => [test.test_code, test]));
}

/** The rule from reference_ranges.json. All limits are inclusive. */
export function flagValue(range: ReferenceRange, value: number): Flag {
  const { normal, critical } = range;
  if (critical.low !== null && value <= critical.low) return 'critical';
  if (critical.high !== null && value >= critical.high) return 'critical';
  if (normal.low !== null && value < normal.low) return 'abnormal';
  if (normal.high !== null && value > normal.high) return 'abnormal';
  return 'normal';
}

/**
 * Every flag the result could have. An exact value has one. A result such as
 * "<3.0" stands for a whole interval, which can cross a limit and have several.
 */
export function possibleFlags(
  range: ReferenceRange,
  comparator: Comparator,
  value: number,
): Flag[] {
  if (comparator === '') return [flagValue(range, value)];

  const isBelow = comparator.startsWith('<');
  const [from, to] = isBelow ? [0, value] : [value, Infinity];
  const includesValue = comparator.endsWith('=');
  const step = 1e-9;
  // A flag can only change at a limit, so testing both sides of each is enough.
  const points = [
    from,
    to,
    isBelow ? value - step : value + step,
    ...[range.normal, range.critical]
      .flatMap(({ low, high }) => [low, high])
      .filter((limit) => limit !== null)
      .flatMap((limit) => [limit - step, limit, limit + step]),
  ].filter(
    (point) =>
      point >= from && point <= to && (includesValue || point !== value),
  );
  return [...new Set(points.map((point) => flagValue(range, point)))];
}
