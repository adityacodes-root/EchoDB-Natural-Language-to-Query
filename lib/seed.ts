import "dotenv/config";
import fs from 'fs';
import csv from 'csv-parser';
import path from 'path';
import type { PoolClient } from 'pg';
import { DATASET_OPTIONS, type DatasetDefinition } from './datasets';

type CsvRow = Record<string, string>;
type DatasetValue = string | number | boolean | null;
type PreparedDataset = {
  dataset: DatasetDefinition;
  filePath: string;
  values: DatasetValue[][];
};

function parseDate(dateString: string): string {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dateString);
  if (!match) {
    throw new Error(`Could not parse date: ${dateString}`);
  }

  const [, month, day, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function isMissingValue(value: string, sqlType: string) {
  const normalized = value.trim().toLowerCase();
  const textField = /^(TEXT|VARCHAR|CHAR)/.test(sqlType);
  return (
    ['', 'na', 'n/a', 'null', 'nan'].includes(normalized) ||
    (!textField && normalized === 'none')
  );
}

function getImportFields(dataset: DatasetDefinition) {
  return dataset.fields.filter(
    (field) => !(field.sqlType.startsWith('SERIAL') && field.sqlType.includes('PRIMARY KEY')),
  );
}

function findSourceColumn(
  dataset: DatasetDefinition,
  fieldName: string,
  row: CsvRow,
) {
  if (dataset.id === 'unicorns' && fieldName === 'select_investors') {
    return ['Select Investors', 'Select Inverstors'].find((column) => column in row);
  }
  return dataset.fields.find((field) => field.name === fieldName)?.sourceColumn ?? fieldName;
}

function resolveDatasetFile(dataset: DatasetDefinition) {
  const filePath = dataset.files
    .map((fileName) => path.join(process.cwd(), fileName))
    .find((candidate) => fs.existsSync(candidate));

  if (!filePath) {
    throw new Error(
      `Dataset "${dataset.label}" not found. Place ${dataset.files.join(' or ')} in the project root.`,
    );
  }

  return filePath;
}

async function readCsvRows(filePath: string): Promise<CsvRow[]> {
  const rows: CsvRow[] = [];
  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row: CsvRow) => rows.push(row))
      .on('end', resolve)
      .on('error', reject);
  });

  return rows;
}

function parseFieldValue(
  dataset: DatasetDefinition,
  fieldName: string,
  sqlType: string,
  rawValue: string | undefined,
  rowNumber: number,
): DatasetValue {
  let value = rawValue?.trim() ?? '';
  if (dataset.id === 'unicorns' && fieldName === 'valuation') {
    value = value.replace(/[$,]/g, '');
  }
  if (isMissingValue(value, sqlType)) return null;

  if (dataset.id === 'unicorns' && fieldName === 'date_joined') {
    return parseDate(value);
  }

  if (/^(INTEGER|BIGINT|NUMERIC|DECIMAL|DOUBLE PRECISION)/.test(sqlType)) {
    const numberValue = Number(value.replace(/,/g, ''));
    if (!Number.isFinite(numberValue)) {
      throw new Error(
        `Invalid number in ${dataset.files[0]} row ${rowNumber}, field ${fieldName}: ${value}`,
      );
    }
    if (/^(INTEGER|BIGINT)/.test(sqlType) && !Number.isInteger(numberValue)) {
      throw new Error(
        `Expected an integer in ${dataset.files[0]} row ${rowNumber}, field ${fieldName}: ${value}`,
      );
    }
    return numberValue;
  }

  if (sqlType === 'BOOLEAN') {
    const normalized = value.toLowerCase();
    if (['true', '1', 'yes'].includes(normalized)) return true;
    if (['false', '0', 'no'].includes(normalized)) return false;
    throw new Error(
      `Invalid boolean in ${dataset.files[0]} row ${rowNumber}, field ${fieldName}: ${value}`,
    );
  }

  if (sqlType === 'TIMESTAMPTZ' && Number.isNaN(Date.parse(value))) {
    throw new Error(
      `Invalid timestamp in ${dataset.files[0]} row ${rowNumber}, field ${fieldName}: ${value}`,
    );
  }

  return value;
}

async function prepareDataset(
  dataset: DatasetDefinition,
  filePath: string,
): Promise<PreparedDataset> {
  const rows = await readCsvRows(filePath);
  const firstRow = rows[0];
  if (!firstRow) {
    throw new Error(`Dataset file is empty: ${filePath}`);
  }

  const fields = getImportFields(dataset);
  const sourceColumns = fields.map((field) =>
    findSourceColumn(dataset, field.name, firstRow),
  );
  for (const sourceColumn of sourceColumns) {
    if (!sourceColumn || !(sourceColumn in firstRow)) {
      throw new Error(
        `Dataset file ${path.basename(filePath)} is missing a required column.`,
      );
    }
  }

  const values = rows.map((row, rowIndex) =>
    fields.map((field) => {
      const sourceColumn = findSourceColumn(dataset, field.name, row);
      const value = parseFieldValue(
        dataset,
        field.name,
        field.sqlType,
        sourceColumn ? row[sourceColumn] : undefined,
        rowIndex + 2,
      );
      if (field.sqlType.includes('NOT NULL') && value === null) {
        throw new Error(
          `Missing required value in ${path.basename(filePath)} row ${rowIndex + 2}, field ${field.name}.`,
        );
      }
      return value;
    }),
  );

  return { dataset, filePath, values };
}

async function prepareAllDatasets() {
  const prepared: PreparedDataset[] = [];
  for (const dataset of DATASET_OPTIONS) {
    const filePath = resolveDatasetFile(dataset);
    prepared.push(await prepareDataset(dataset, filePath));
  }
  return prepared;
}

export async function validateDatasetFiles() {
  const prepared = await prepareAllDatasets();
  return prepared.map(({ dataset, values }) => ({
    dataset: dataset.label,
    rows: values.length,
  }));
}

function quoteIdentifier(identifier: string) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

async function stageDataset(client: PoolClient, prepared: PreparedDataset) {
  const { dataset, values } = prepared;
  const stagingTable = `echodb_staging_${dataset.tableName}`;
  const importFields = getImportFields(dataset);
  const quotedStagingTable = quoteIdentifier(stagingTable);
  const quotedColumns = importFields
    .map(({ name }) => quoteIdentifier(name))
    .join(', ');
  const createTableSql = `CREATE TABLE ${quotedStagingTable} (${dataset.fields
    .map(({ name, sqlType }) => `${quoteIdentifier(name)} ${sqlType}`)
    .join(', ')})`;
  const batchSize = Math.min(500, Math.floor(60000 / importFields.length));

  await client.query(`DROP TABLE IF EXISTS ${quotedStagingTable}`);
  await client.query(createTableSql);

  for (let offset = 0; offset < values.length; offset += batchSize) {
    const batch = values.slice(offset, offset + batchSize);
    const parameters = batch.flat();
    const placeholders = batch
      .map((_, rowIndex) => {
        const firstIndex = rowIndex * importFields.length;
        return `(${importFields
          .map((__, fieldIndex) => `$${firstIndex + fieldIndex + 1}`)
          .join(', ')})`;
      })
      .join(', ');
    await client.query(
      `INSERT INTO ${quotedStagingTable} (${quotedColumns}) VALUES ${placeholders}`,
      parameters,
    );
  }
}

async function replaceDatasetTables(
  client: PoolClient,
  prepared: PreparedDataset[],
) {
  for (const { dataset } of prepared) {
    await client.query(
      `DROP TABLE IF EXISTS ${quoteIdentifier(dataset.tableName)}`,
    );
    await client.query(
      `ALTER TABLE ${quoteIdentifier(`echodb_staging_${dataset.tableName}`)} RENAME TO ${quoteIdentifier(dataset.tableName)}`,
    );
  }
}

export async function seed() {
  const prepared = await prepareAllDatasets();
  const { withTransaction } = await import('./db');
  await withTransaction(async (client) => {
    for (const dataset of prepared) {
      await stageDataset(client, dataset);
    }
    await replaceDatasetTables(client, prepared);
  });
  for (const { dataset, filePath, values } of prepared) {
    console.log(
      `Imported ${values.length} rows into "${dataset.tableName}" from ${path.basename(filePath)}`,
    );
  }
}

async function main() {
  const validateOnly = process.argv.includes('--validate');
  try {
    if (validateOnly) {
      const summary = await validateDatasetFiles();
      for (const { dataset, rows } of summary) {
        console.log(`Validated ${rows} rows for "${dataset}"`);
      }
    } else {
      await seed();
    }
  } catch (error) {
    console.error(
      validateOnly ? 'Failed to validate dataset files:' : 'Failed to seed dataset tables:',
      error,
    );
    process.exitCode = 1;
  } finally {
    if (!validateOnly) {
      try {
        const { closePool } = await import('./db');
        await closePool();
      } catch (error) {
        console.error('Failed to close the database connection:', error);
        process.exitCode = 1;
      }
    }
  }
}

void main();
