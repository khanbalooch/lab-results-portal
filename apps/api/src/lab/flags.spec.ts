import { config } from '../config.js';
import {
  flagValue,
  loadReferenceRanges,
  possibleFlags,
  type Comparator,
} from './flags.js';

const ranges = loadReferenceRanges(config.referenceRangesPath);
const range = (code: string) => ranges.get(code)!;

test.each([
  // Potassium: normal 3.5-5.3, critical <=2.5 or >=6.5
  ['K', 2.5, 'critical'],
  ['K', 2.51, 'abnormal'],
  ['K', 3.49, 'abnormal'],
  ['K', 3.5, 'normal'],
  ['K', 5.3, 'normal'],
  ['K', 5.31, 'abnormal'],
  ['K', 6.49, 'abnormal'],
  ['K', 6.5, 'critical'],
  // null limits: no critical low for creatinine, no critical at all for TSH
  ['CREA', 1, 'abnormal'],
  ['CREA', 400, 'critical'],
  ['TSH', 900, 'abnormal'],
  ['CRP', 0, 'normal'],
])('%s %d is %s', (code, value, expected) => {
  expect(flagValue(range(code), value)).toBe(expected);
});

test.each<[string, Comparator, number, string[]]>([
  ['TSH', '<', 0.1, ['abnormal']],
  ['CRP', '>', 300, ['critical']],
  ['CRP', '<', 5, ['normal']],
  ['CRP', '<=', 5, ['normal']],
  ['PLT', '<', 30, ['critical']],
  ['TSH', '<', 0.4, ['abnormal']],
  ['TSH', '<=', 0.4, ['abnormal', 'normal']],
  // Cannot be decided: the interval crosses at least one limit
  ['K', '<', 3, ['abnormal', 'critical']],
  ['CRP', '>', 200, ['abnormal', 'critical']],
  ['HGB', '<', 500, ['abnormal', 'critical', 'normal']],
])('%s %s%d could be %j', (code, comparator, value, expected) => {
  expect(possibleFlags(range(code), comparator, value).sort()).toEqual(
    expected,
  );
});
