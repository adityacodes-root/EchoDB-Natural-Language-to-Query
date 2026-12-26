import "dotenv/config";
import fs from 'fs';
import csv from 'csv-parser';
import path from 'path';

function parseDate(dateString: string): string {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dateString);
  if (!match) {
    throw new Error(`Could not parse date: ${dateString}`);
  }

  const [, month, day, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

export async function seed() {
  const { executeQuery } = await import('./db');
  const csvFilePath = ['Unicorn_Companies.csv', 'unicorns.csv']
    .map((fileName) => path.join(process.cwd(), fileName))
    .find((filePath) => fs.existsSync(filePath));

  if (!csvFilePath) {
    throw new Error(
      'Dataset not found. Place Unicorn_Companies.csv or unicorns.csv in the project root.',
    );
  }

  const rows: Record<string, string>[] = [];

  await new Promise((resolve, reject) => {
    fs.createReadStream(csvFilePath)
      .pipe(csv())
      .on('data', (row: Record<string, string>) => rows.push(row))
      .on('end', resolve)
      .on('error', reject);
  });

  const records = rows.map((row, index) => {
    const company = row.Company?.trim();
    const rawValuation = row['Valuation ($B)'] || row.Valuation;
    const valuation = Number(rawValuation?.replace(/[$,]/g, ''));
    const investors = row['Select Investors'] || row['Select Inverstors'];
    const requiredFields = [company, row.Country, row.City, row.Industry, investors];

    if (requiredFields.some((value) => !value?.trim()) || !Number.isFinite(valuation)) {
      throw new Error(`Invalid required data in CSV row ${index + 2}`);
    }

    return {
      company,
      valuation,
      dateJoined: parseDate(row['Date Joined']),
      country: row.Country,
      city: row.City,
      industry: row.Industry,
      investors,
    };
  });

  await executeQuery(`DROP TABLE IF EXISTS unicorns;`);
  console.log('Dropped existing "unicorns" table');

  await executeQuery(`
    CREATE TABLE unicorns (
      id SERIAL PRIMARY KEY,
      company VARCHAR(255) NOT NULL,
      valuation DECIMAL(10, 2) NOT NULL,
      date_joined DATE,
      country VARCHAR(255) NOT NULL,
      city VARCHAR(255) NOT NULL,
      industry VARCHAR(255) NOT NULL,
      select_investors TEXT NOT NULL
    );
  `);

  console.log('Created "unicorns" table');

  for (const record of records) {
    await executeQuery(
      `INSERT INTO unicorns (company, valuation, date_joined, country, city, industry, select_investors)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        record.company,
        record.valuation,
        record.dateJoined,
        record.country,
        record.city,
        record.industry,
        record.investors,
      ],
    );
  }

  console.log(`Seeded ${records.length} rows into "unicorns" table`);
}

async function main() {
  const { closePool } = await import('./db');
  try {
    await seed();
  } catch (error) {
    console.error('Failed to seed unicorns table:', error);
    process.exitCode = 1;
  } finally {
    try {
      await closePool();
    } catch (error) {
      console.error('Failed to close the database connection:', error);
      process.exitCode = 1;
    }
  }
}

void main();
