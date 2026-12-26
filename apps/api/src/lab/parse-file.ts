import { parse } from 'csv-parse/sync';

export type Lab = 'A' | 'B' | 'C';
type DateFormat = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';

/** One record exactly as the lab sent it, with the fields located but not yet trusted. */
export interface RawRecord {
  lab: Lab;
  /** Where to find it in the file, for the person who checks it. */
  position: string;
  sourceId: string;
  nhsNumber: string;
  name: string;
  dateOfBirth: string;
  test: string;
  /** Lab A sends a code and a name; they must agree. */
  testName?: string;
  value: string;
  unit: string;
  collected: string;
  dateFormat: DateFormat;
  labFlag: string;
  /** Set when the fields cannot be located reliably. No other check is useful then. */
  structureProblem?: string;
  original: unknown;
}

/** The whole file is refused. The message is shown to Lab Staff. */
export class UnreadableFileError extends Error {}

const LAB_A_COLUMNS =
  'result_id,nhs_number,patient_name,date_of_birth,test_code,test_name,result,unit,collected_date';
const LAB_C_COLUMNS =
  'Accession No,Patient,DOB,NHS No,Analyte,Value,Units,Collected';

export function parseFile(content: Buffer): { lab: Lab; records: RawRecord[] } {
  let text: string;
  try {
    // Decoding strictly: a wrong encoding would silently corrupt names.
    text = new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch {
    throw new UnreadableFileError('The file is not valid UTF-8 text.');
  }
  const parsed = /^\s*[{[]/.test(text) ? parseLabB(text) : parseCsv(text);
  if (parsed.records.length === 0) {
    throw new UnreadableFileError('The file contains no records.');
  }
  return parsed;
}

function parseCsv(text: string): { lab: Lab; records: RawRecord[] } {
  let rows: { record: string[]; info: { lines: number } }[];
  try {
    // Wrong column counts are allowed here so that each such row can be held.
    rows = parse(text, {
      info: true,
      relax_column_count: true,
      skip_empty_lines: true,
    }) as unknown as typeof rows;
  } catch {
    throw new UnreadableFileError(
      'The CSV is damaged (for example, a quote is never closed).',
    );
  }
  const header = rows[0]?.record ?? [];
  const columns = header.map((column) => column.trim()).join(',');
  const lab =
    columns === LAB_A_COLUMNS ? 'A' : columns === LAB_C_COLUMNS ? 'C' : null;
  if (!lab) {
    throw new UnreadableFileError(
      'The columns do not match a known lab format (Lab A or Lab C).',
    );
  }
  const records = rows.slice(1).map(({ record: cells, info }): RawRecord => {
    const cell = (index: number) => (cells[index] ?? '').trim();
    const common = {
      position: `Line ${info.lines}`,
      sourceId: cell(0),
      labFlag: '',
      original:
        cells.length === header.length
          ? Object.fromEntries(header.map((name, i) => [name, cells[i]]))
          : { columns: cells },
      structureProblem: findStructureProblem(cells, header.length),
    };
    return lab === 'A'
      ? {
          ...common,
          lab,
          nhsNumber: cell(1),
          name: cell(2),
          dateOfBirth: cell(3),
          test: cell(4),
          testName: cell(5),
          value: cell(6),
          unit: cell(7),
          collected: cell(8),
          dateFormat: 'DD/MM/YYYY',
        }
      : {
          ...common,
          lab,
          name: cell(1),
          dateOfBirth: cell(2),
          nhsNumber: cell(3),
          test: cell(4),
          value: cell(5),
          unit: cell(6),
          collected: cell(7),
          dateFormat: 'MM/DD/YYYY',
        };
  });
  return { lab, records };
}

function findStructureProblem(
  cells: string[],
  expected: number,
): string | undefined {
  // No lab field spans lines. A stray quote can swallow the end of one patient's
  // row and the start of the next, and still leave the right number of columns.
  if (cells.some((cell) => /[\r\n]/.test(cell))) {
    return 'A stray quote joined several rows into one, so the results in them cannot be told apart. Check every row shown here with the lab.';
  }
  if (cells.length !== expected) {
    return `The row has ${cells.length} columns instead of ${expected}, so its values cannot be matched to the right fields. An unquoted comma is a common cause.`;
  }
  return undefined;
}

type JsonObject = Record<string, unknown>;
const asObject = (value: unknown): JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
const asText = (value: unknown): string =>
  typeof value === 'string'
    ? value.trim()
    : value === null || value === undefined
      ? ''
      : JSON.stringify(value);

function parseLabB(text: string): { lab: Lab; records: RawRecord[] } {
  let file: JsonObject;
  try {
    file = asObject(JSON.parse(text));
  } catch {
    throw new UnreadableFileError('The JSON is damaged and cannot be read.');
  }
  if (file.laboratory !== 'Lab B' || !Array.isArray(file.reports)) {
    throw new UnreadableFileError(
      'The JSON does not match the known Lab B format.',
    );
  }
  const records = file.reports.flatMap((item: unknown, reportIndex: number) => {
    const { observations, ...report } = asObject(item);
    const patient = asObject(report.patient);
    const reportName = `Report ${asText(report.reportId) || `#${reportIndex + 1}`}`;
    const toRecord = (
      observation: JsonObject,
      position: string,
      structureProblem?: string,
    ): RawRecord => ({
      lab: 'B',
      position,
      sourceId: asText(observation.observationId),
      nhsNumber: asText(patient.nhsNumber),
      name: [patient.givenName, patient.familyName]
        .map(asText)
        .join(' ')
        .trim(),
      dateOfBirth: asText(patient.birthDate),
      test: asText(observation.test),
      value: asText(observation.value),
      unit: asText(observation.units),
      collected: asText(report.collectedAt),
      dateFormat: 'YYYY-MM-DD',
      labFlag: asText(observation.labFlag),
      structureProblem,
      original: structureProblem ? item : { ...report, observation },
    });
    if (!Array.isArray(observations) || observations.length === 0) {
      return [toRecord({}, reportName, 'The report has no list of results.')];
    }
    return observations.map((observation: unknown, index: number) =>
      toRecord(asObject(observation), `${reportName}, result ${index + 1}`),
    );
  });
  return { lab: 'B', records };
}
