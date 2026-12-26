export type SchemaField = {
  name: string;
  sqlType: string;
  description: string;
  example?: string;
  sourceColumn?: string;
};

export const UNICORNS_SCHEMA = [
  {
    name: "id",
    sqlType: "SERIAL PRIMARY KEY",
    description: "Generated unique identifier for this company record.",
    example: "1",
  },
  {
    name: "company",
    sqlType: "VARCHAR(255) NOT NULL",
    description: "Name of the company.",
    example: "ByteDance",
  },
  {
    name: "valuation",
    sqlType: "DECIMAL(10, 2) NOT NULL",
    description: "Company valuation in billions of US dollars.",
    example: "$140.00B",
  },
  {
    name: "date_joined",
    sqlType: "DATE",
    description: "Date the company reached unicorn status. This field can be null.",
    example: "2017-04-07",
  },
  {
    name: "country",
    sqlType: "VARCHAR(255) NOT NULL",
    description: "Country associated with the company in the dataset.",
    example: "China",
  },
  {
    name: "city",
    sqlType: "VARCHAR(255) NOT NULL",
    description: "City associated with the company in the dataset.",
    example: "Beijing",
  },
  {
    name: "industry",
    sqlType: "VARCHAR(255) NOT NULL",
    description: "Industry category assigned to the company.",
    example: "Artificial intelligence",
  },
  {
    name: "select_investors",
    sqlType: "TEXT NOT NULL",
    description: "Comma-separated list of investors.",
    example:
      "Sequoia Capital China, SIG Asia Investments, Sina Weibo, Softbank Group",
  },
] as const satisfies readonly SchemaField[];

export const UNICORNS_SCHEMA_SQL = `unicorns (
${UNICORNS_SCHEMA.map(({ name, sqlType }) => `  ${name} ${sqlType}`).join(",\n")}
);`;

export const CREATE_UNICORNS_TABLE_SQL = `CREATE TABLE ${UNICORNS_SCHEMA_SQL}`;
