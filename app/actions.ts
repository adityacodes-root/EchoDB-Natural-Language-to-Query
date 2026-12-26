"use server";

import { Config, configSchema, explanationsSchema, Result } from "@/lib/types";
import { google } from "@ai-sdk/google";
import { generateObject } from "ai";
import { z } from "zod";
import { executeQuery } from "@/lib/db";
import { getDataset, type DatasetId, getDatasetSchemaSql } from "@/lib/datasets";

/**
 * Converts natural language input to SQL query using Gemini
 * @param input - Natural language query from user
 * @returns Generated SQL query as string
 */
export const generateQuery = async (input: string, datasetId: DatasetId) => {
  "use server";
  try {
    const dataset = getDataset(datasetId);
    // Use Gemini to generate SQL query from natural language
    const result = await generateObject({
      model: google("gemini-2.5-flash"),
      // System prompt containing database schema and rules
      system: `You are a SQL (postgres) and data visualization expert. Your job is to help the user write SQL queries for the selected dataset.

    The selected dataset is "${dataset.label}". Its only table is:
    ${getDatasetSchemaSql(dataset)}
    Dataset-specific guidance: ${dataset.promptNotes}
    Query only this selected table.

    You can help with all types of SQL operations (SELECT, INSERT, UPDATE, DELETE, CREATE TABLE, DROP TABLE, etc.).
    Only ALTER, GRANT, and REVOKE operations are not allowed for safety reasons.

    For text matching, use case-insensitive comparisons. Preserve the selected dataset's units and null semantics.
    Use ONLY exact column names from the schema above and respect their SQL types (TEXT vs BOOLEAN vs numeric).
    In PostgreSQL, split delimited text columns with unnest(string_to_array(column_name, delimiter)) (never UNSTRING_SPLIT or STRING_SPLIT).
    Guard divisions against zero with NULLIF(divisor, 0).
    When answering questions about a specific record, include its identifying column.
    Note: if the user asks for a rate, return it as a decimal. For example, 0.1 would be 10%.
    For SELECT queries, return identifying labels and quantitative values suitable for visualization when appropriate. There should be at least two columns when a useful comparison is possible.
    `,
      // User's natural language query
      prompt: `Generate the SQL query to perform the requested operation: ${input}`,
      // Schema validation for the response
      schema: z.object({
        query: z.string(),
      }),
    });
    return result.object.query;
  } catch (e) {
    console.error(e);
    if (e instanceof Error && e.message.includes("API key not valid")) {
      throw new Error(
        "The Gemini API key is invalid. Update GOOGLE_GENERATIVE_AI_API_KEY in .env and restart the dev server.",
      );
    }
    throw new Error("Failed to generate SQL query. Check the dev server logs.");
  }
};

/**
 * Executes the generated SQL query with safety checks
 * @param query - SQL query to execute
 * @returns Query results or operation status
 */
export const runGenerateSQLQuery = async (
  query: string,
  datasetId: DatasetId,
) => {
  "use server";
  const dataset = getDataset(datasetId);
  // Safety check: Prevent unsafe DDL/DCL operations without blocking normal words
  // like "alternate_forms_count" or string literals/comments containing those substrings.
  const sanitizedSql = query
    .replace(/--[^\n]*(?:\n|$)/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:''|[^'])*'/g, "''");
  if (/\b(alter|grant|revoke)\b/i.test(sanitizedSql)) {
    throw new Error("Unsafe operations are not allowed");
  }

  let data;
  try {
    // Execute the query
    data = await executeQuery(query);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "42P01"
    ) {
      throw new Error(
        `The "${dataset.label}" table is missing. Run npm.cmd run seed to import the datasets.`,
      );
    }
    throw error;
  }

  // Handle different types of operations.
  // In pg, SELECT, WITH ... SELECT, RETURNING, EXPLAIN, SHOW, TABLE, and VALUES
  // all populate result.fields even when zero rows are returned.
  const firstKeyword = query
    .replace(/^(?:\s*(?:--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/))+/, "")
    .trim()
    .split(/\s+/)[0]
    ?.toUpperCase();
  const returnsRows =
    (Array.isArray(data.fields) && data.fields.length > 0) ||
    data.command === "SELECT";

  if (returnsRows) {
    return data.rows as Result[];
  }

  // Return operation status for non-returning statements (INSERT, UPDATE, DELETE, etc.)
  return {
    message: "Operation completed successfully",
    affectedRows: data.rowCount,
    operation: data.command || firstKeyword || "QUERY",
  };
};

/**
 * Explains the generated SQL query in simple terms
 * @param input - Original natural language query
 * @param sqlQuery - Generated SQL query
 * @returns Structured explanation of the query
 */
export const explainQuery = async (
  input: string,
  sqlQuery: string,
  datasetId: DatasetId,
) => {
  "use server";
  try {
    const dataset = getDataset(datasetId);
    const result = await generateObject({
      model: google("gemini-2.5-flash"),
      schema: z.object({
        explanations: explanationsSchema,
      }),
      // System prompt for explanation generation
      system: `You are a SQL (postgres) expert. Your job is to explain to the user write a SQL query you wrote to retrieve the data they asked for. The table schema is as follows:
    ${getDatasetSchemaSql(dataset)}
    Selected dataset: ${dataset.label}.
    Dataset-specific guidance: ${dataset.promptNotes}

    When you explain you must take a section of the query, and then explain it. Each "section" should be unique. So in a query like: "SELECT * FROM ${dataset.tableName} limit 20", the sections could be "SELECT *", "FROM ${dataset.tableName}", "LIMIT 20".
    If a section doesnt have any explanation, include it, but leave the explanation empty.

    `,
      // Prompt for explanation generation
      prompt: `Explain the SQL query you generated to retrieve the data the user wanted. Assume the user is not an expert in SQL. Break down the query into steps. Be concise.

      User Query:
      ${input}

      Generated SQL Query:
      ${sqlQuery}`,
    });
    return result.object;
  } catch (e) {
    console.error(e);
    throw new Error("Failed to generate query");
  }
};

/**
 * Generates chart configuration based on query results
 * @param results - Query results to visualize
 * @param userQuery - Original user query
 * @returns Chart configuration with colors
 */
export const generateChartConfig = async (
  results: Result[],
  userQuery: string,
  datasetId: DatasetId,
) => {
  "use server";
  const dataset = getDataset(datasetId);
  const system = `You are a data visualization expert. The data comes from the ${dataset.label} dataset. ${dataset.promptNotes}`;

  try {
    // Generate chart configuration using Gemini
    const { object: config } = await generateObject({
      model: google("gemini-2.5-flash"),
      system,
      prompt: `Given the following SQL query result, choose the chart type and configuration that best visualizes the data and answers the user's query.

      Chart type selection rules (do NOT default to "bar" for every query):
      - "line": Use for trends or changes over time (years, dates, months, timestamps, generations, or any ordered numeric sequence). For multiple groups over time, set multipleLines: true, measurementColumn, and lineCategories.
      - "area": Use for cumulative totals, volume over time, or filled magnitude trends across an ordered axis.
      - "pie": Use for part-to-whole composition, proportions, percentages, or counts across 2 to 7 categories with a single positive quantitative column (e.g., disposition breakdown, legendary vs non-legendary, top 5 shares). Never use pie for > 7 categories, negative values, or averages/rates.
      - "scatter": Use to show correlation or distribution between two quantitative numeric columns (e.g., attack vs defense, radius vs period, stars vs forks, NA sales vs JP sales). Both xKey and yKeys[0] MUST be numeric.
      - "horizontalBar": Use for ranked comparisons when category labels are long (titles, company names, repository names, combined types) or when there are more than 10 categories.
      - "bar": Use for discrete categorical comparisons with short labels and 10 or fewer categories, or grouped comparisons of multiple metrics across a few categories.

      Schema requirements:
      - xKey and every entry in yKeys must match column names present in the data verbatim.
      - For pie, xKey is the category column and yKeys has exactly 1 numeric column.
      - For scatter, xKey is the numeric x-axis column and yKeys has exactly 1 numeric y-axis column.
      - Set legend to true when showing multiple series, pie slices, or categories.

      User Query:
      ${userQuery}

      Data:
      ${JSON.stringify(results, null, 2)}`,
      schema: configSchema,
    });

    // Generate color scheme for the chart
    const colors: Record<string, string> = {};
    config.yKeys.forEach((key, index) => {
      colors[key] = `hsl(var(--chart-${index + 1}))`;
    });

    // Return complete chart configuration
    const updatedConfig: Config = { ...config, colors };
    return { config: updatedConfig };
  } catch (e) {
    // @ts-expect-errore
    console.error(e.message);
    throw new Error("Failed to generate chart suggestion");
  }
};

/**
 * Handles chatbot queries by combining database access with Gemini
 * @param question - User's question about the selected dataset
 * @returns Generated response based on database data
 */
export const handleChatbotQuery = async (
  question: string,
  datasetId: DatasetId,
) => {
  "use server";
  try {
    const dataset = getDataset(datasetId);
    // First, generate a SQL query based on the question
    const query = await generateQuery(question, datasetId);
    if (!query) {
      throw new Error("Failed to generate query");
    }

    // Execute the query to get actual data
    const result = await runGenerateSQLQuery(query, datasetId);
    if (!result || (Array.isArray(result) && result.length === 0)) {
      return "I couldn't find any data matching your question. Could you please rephrase or try a different question?";
    }

    // Use Gemini to generate a natural language response based on the data
    const response = await generateObject({
      model: google("gemini-2.5-flash"),
      system: `You are a helpful assistant that explains data from the ${dataset.label} dataset.
      You will be given a question and the corresponding data from the database.
      Your task is to provide a clear, concise, and natural explanation of the data.
      Dataset-specific guidance: ${dataset.promptNotes}
      - Be precise about the units and meaning of each field.
      - Be specific and include relevant numbers in your response
      - If the data shows trends or patterns, point them out
      - Keep your response focused and to the point`,
      prompt: `Question: ${question}\n\nData: ${JSON.stringify(result, null, 2)}`,
      schema: z.object({
        answer: z.string(),
      }),
    });

    return response.object.answer;
  } catch (error) {
    console.error("Error in chatbot query:", error);
    return "I apologize, but I encountered an error while processing your question. Please try again.";
  }
};
