import { catalogue, findTestCode, unitKey } from './catalogue.js';
import {
  possibleFlags,
  type Comparator,
  type Flag,
  type ReferenceRange,
  type ReferenceRanges,
} from './flags.js';
import type { RawRecord } from './parse-file.js';

export type IssueCode =
  | 'STRUCTURE'
  | 'MISSING_ID'
  | 'NHS_NUMBER'
  | 'PATIENT_DETAILS'
  | 'IDENTITY_MISMATCH'
  | 'DATE'
  | 'UNKNOWN_TEST'
  | 'UNIT'
  | 'NO_VALUE'
  | 'IMPLAUSIBLE'
  | 'FLAG_UNCERTAIN'
  | 'DUPLICATE'
  | 'CONFLICT';

export interface Issue {
  code: IssueCode;
  message: string;
}

/** A result in the portal's one format. */
export interface CleanResult {
  sourceId: string;
  nhsNumber: string;
  name: string;
  dateOfBirth: string;
  testCode: string;
  testName: string;
  comparator: Comparator;
  value: number;
  unit: string;
  collectedAt: string;
  flag: Flag;
}

export interface CheckedRecord {
  raw: RawRecord;
  issues: Issue[];
  /** Present only when there are no issues. */
  result: CleanResult | null;
  /** The NHS number when it is valid, even if the record is held. */
  nhsNumber: string | null;
  /** True if the value, taken at face value, could be critical. */
  mayBeCritical: boolean;
}

export function checkRecord(
  raw: RawRecord,
  ranges: ReferenceRanges,
  now: Date,
): CheckedRecord {
  const issues: Issue[] = [];
  const fail = (code: IssueCode, message: string) => {
    issues.push({ code, message });
    return null;
  };

  if (raw.structureProblem) {
    fail('STRUCTURE', raw.structureProblem);
    // The value cannot be located, so nobody can say that it is not critical.
    return { raw, issues, result: null, nhsNumber: null, mayBeCritical: true };
  }

  if (!raw.sourceId) {
    fail(
      'MISSING_ID',
      'The result ID is missing, so a repeat of this record could not be detected.',
    );
  }

  const nhsNumber = checkNhsNumber(raw.nhsNumber, fail);
  const name = tidyName(raw.name);
  if (!name) fail('PATIENT_DETAILS', 'The patient name is missing.');

  const today = londonDate(now);
  const dateOfBirth = toIsoDate(raw.dateOfBirth, raw.dateFormat);
  if (!dateOfBirth) {
    fail(
      'PATIENT_DETAILS',
      `The date of birth "${raw.dateOfBirth}" is not a real date in the format ${raw.dateFormat}.`,
    );
  } else if (dateOfBirth > today) {
    fail(
      'PATIENT_DETAILS',
      `The date of birth ${dateOfBirth} is in the future.`,
    );
  }

  const collectedAt = toCollectedAt(raw);
  const collectedDay = collectedAt && londonDay(collectedAt);
  if (!collectedDay) {
    fail(
      'DATE',
      `The collection date "${raw.collected}" is not a real date in the format ${raw.dateFormat}.`,
    );
  } else if (collectedDay > today) {
    fail('DATE', `The collection date ${collectedDay} is in the future.`);
  } else if (dateOfBirth && collectedDay < dateOfBirth) {
    fail(
      'DATE',
      `The collection date ${collectedDay} is before the patient was born.`,
    );
  }

  const testCode = findTestCode(raw.test);
  const range = testCode ? ranges.get(testCode) : undefined;
  if (!range) {
    fail(
      'UNKNOWN_TEST',
      `There is no reference range for the test "${raw.test}", so the result cannot be flagged.`,
    );
  }
  const nameCode = raw.testName ? findTestCode(raw.testName) : undefined;
  if (range && raw.testName && nameCode !== testCode) {
    fail(
      'UNKNOWN_TEST',
      `The test code "${raw.test}" and test name "${raw.testName}" do not match.`,
    );
  }

  const measured = parseValue(raw.value);
  if (!measured) {
    fail(
      'NO_VALUE',
      raw.value
        ? `The result "${raw.value}" is not a number.`
        : 'The result is empty.',
    );
  } else if (measured.value < 0) {
    fail(
      'NO_VALUE',
      `The result ${raw.value} is negative, which is not possible.`,
    );
  }

  const factor = range && catalogue[range.test_code].units[unitKey(raw.unit)];
  if (range && factor === undefined) {
    fail(
      'UNIT',
      raw.unit
        ? `The unit "${raw.unit}" is not known for ${range.test_name}.`
        : `The unit is missing. ${range.unit} is expected, but a unit is never assumed.`,
    );
  }

  // An unreadable number, such as "7.2*", could be critical. "PENDING" is not a result.
  let mayBeCritical = Boolean(range) && !measured && /\d/.test(raw.value);
  let value: number | null = null;
  let flag: Flag | null = null;
  if (range && measured && measured.value >= 0) {
    const flagsWith = (unitFactor: number) =>
      possibleFlags(
        range,
        measured.comparator,
        convert(measured.value, unitFactor),
      );
    if (factor !== undefined) {
      const converted = convert(measured.value, factor);
      const flags = flagsWith(factor);
      value = converted;
      flag = flags.length === 1 ? flags[0] : null;
      checkPossible(range, converted, fail);
      if (!flag) {
        fail(
          'FLAG_UNCERTAIN',
          `The result "${raw.value}" could be ${flags.join(' or ')}. An exact value is needed.`,
        );
      }
    }
    // When the unit is in doubt, consider every unit the test could be in.
    const unitInDoubt = issues.some(({ code }) =>
      ['UNIT', 'IMPLAUSIBLE'].includes(code),
    );
    const factors = unitInDoubt
      ? Object.values(catalogue[range.test_code].units)
      : [factor ?? 1];
    mayBeCritical = factors.some((f) => flagsWith(f).includes('critical'));
  }

  let result: CleanResult | null = null;
  if (
    issues.length === 0 &&
    nhsNumber &&
    dateOfBirth &&
    collectedAt &&
    range &&
    measured &&
    value !== null &&
    flag
  ) {
    result = {
      sourceId: raw.sourceId,
      nhsNumber,
      name,
      dateOfBirth,
      testCode: range.test_code,
      testName: range.test_name,
      comparator: measured.comparator,
      value,
      unit: range.unit,
      collectedAt,
      flag,
    };
  }
  return { raw, issues, result, nhsNumber, mayBeCritical };
}

type Fail = (code: IssueCode, message: string) => null;

function checkPossible(range: ReferenceRange, value: number, fail: Fail) {
  const [min, max] = catalogue[range.test_code].possible;
  if (value < min || value > max) {
    fail(
      'IMPLAUSIBLE',
      `${range.test_name} of ${value} ${range.unit} is not physically plausible. The unit or value is probably wrong.`,
    );
  }
}

function checkNhsNumber(input: string, fail: Fail): string | null {
  const digits = input.replace(/[\s-]/g, '');
  if (!digits) return fail('NHS_NUMBER', 'The NHS number is missing.');
  if (!/^\d{10}$/.test(digits)) {
    return fail(
      'NHS_NUMBER',
      `The NHS number "${input}" does not have 10 digits.`,
    );
  }
  if (/^(\d)\1{9}$/.test(digits)) {
    return fail(
      'NHS_NUMBER',
      `The NHS number "${input}" is a placeholder, not a real number.`,
    );
  }
  // Modulus 11, from the NHS Data Dictionary.
  const sum = Array.from(digits.slice(0, 9), Number).reduce(
    (total, digit, i) => total + digit * (10 - i),
    0,
  );
  const checkDigit = (11 - (sum % 11)) % 11; // 10 can never equal a digit
  if (checkDigit !== Number(digits[9])) {
    return fail(
      'NHS_NUMBER',
      `The NHS number "${input}" fails its check digit, so it was probably mistyped.`,
    );
  }
  return digits;
}

/** "O'BRIEN, Siobhan" and " Siobhan  O'Brien " both become "Siobhan O'Brien". */
function tidyName(input: string): string {
  const [, family, given] = /^([^,]*),(.*)$/.exec(input) ?? [];
  return (given === undefined ? input : `${given} ${family}`)
    .normalize('NFC')
    .trim()
    .split(/\s+/)
    .map((word) =>
      // Lab C writes family names in capitals. Two letters or fewer may be initials.
      word.length > 2 && word === word.toUpperCase()
        ? word.toLowerCase().replace(/(^|['’-])\p{L}/gu, (s) => s.toUpperCase())
        : word,
    )
    .join(' ');
}

/** Lowercase, without accents. Used to search and to compare names. */
export const searchKey = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Same words in any order means the same name. */
export const sameName = (a: string, b: string) =>
  [a, b]
    .map((name) =>
      searchKey(name)
        .split(/[\s-]+/)
        .sort()
        .join(' '),
    )
    .every((key, _, keys) => key === keys[0]);

const datePatterns = {
  'DD/MM/YYYY': /^(?<day>\d{2})\/(?<month>\d{2})\/(?<year>\d{4})$/,
  'MM/DD/YYYY': /^(?<month>\d{2})\/(?<day>\d{2})\/(?<year>\d{4})$/,
  'YYYY-MM-DD': /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/,
};

function toIsoDate(
  input: string,
  format: RawRecord['dateFormat'],
): string | null {
  const parts = datePatterns[format].exec(input)?.groups;
  if (!parts) return null;
  const iso = `${parts.year}-${parts.month}-${parts.day}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // JavaScript turns 31 November into 1 December; comparing back catches that.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso)
    ? iso
    : null;
}

/** Lab A and C send a day. Lab B sends an exact time, kept in UTC. */
function toCollectedAt({
  lab,
  collected,
  dateFormat,
}: RawRecord): string | null {
  if (lab !== 'B') return toIsoDate(collected, dateFormat);
  const day = toIsoDate(collected.slice(0, 10), dateFormat);
  const isTime = /^.{10}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(
    collected,
  );
  const time = new Date(collected);
  return day && isTime && !Number.isNaN(time.getTime())
    ? time.toISOString()
    : null;
}

const londonDate = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(date);
const londonDay = (collectedAt: string) =>
  collectedAt.length === 10 ? collectedAt : londonDate(new Date(collectedAt));

function parseValue(
  input: string,
): { comparator: Comparator; value: number } | null {
  const match =
    /^(<=|>=|<|>)?\s*(-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?)$/.exec(
      input.replace('≤', '<=').replace('≥', '>='),
    );
  if (!match) return null;
  return {
    comparator: (match[1] ?? '') as Comparator,
    value: Number(match[2].replaceAll(',', '')),
  };
}

/** 12 significant digits removes floating-point noise that could cross a limit. */
const convert = (value: number, factor: number) =>
  Number((value * factor).toPrecision(12));
