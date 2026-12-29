import { UNICORNS_SCHEMA, type SchemaField } from "@/lib/schema";

export type DatasetId =
  | "unicorns"
  | "kepler"
  | "video-games"
  | "ai-engineering"
  | "pokemon";

export type DatasetSuggestion = {
  category: string;
  query: string;
};

export type DatasetDefinition = {
  id: DatasetId;
  label: string;
  tableName: string;
  files: string[];
  description: string;
  promptNotes: string;
  fields: SchemaField[];
  suggestions: DatasetSuggestion[];
};

const normalizeIdentifier = (value: string) =>
  value
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");

function createFields(
  sourceColumns: string,
  types: Record<string, string>,
  descriptions: Record<string, string> = {},
  examples: Record<string, string> = {},
): SchemaField[] {
  return sourceColumns.split("|").map((sourceColumn) => {
    const name = normalizeIdentifier(sourceColumn);
    return {
      name,
      sourceColumn,
      sqlType: types[name] ?? "TEXT",
      description:
        descriptions[name] ??
        `${name.replace(/_/g, " ")} value from the source dataset.`,
      ...(examples[name] ? { example: examples[name] } : {}),
    };
  });
}

const keplerTextFields = [
  "kepoi_name",
  "kepler_name",
  "koi_disposition",
  "koi_pdisposition",
  "koi_tce_delivname",
];
const keplerIntegerFields = [
  "rowid",
  "kepid",
  "koi_fpflag_nt",
  "koi_fpflag_ss",
  "koi_fpflag_co",
  "koi_fpflag_ec",
  "koi_tce_plnt_num",
];
const keplerColumns =
  "rowid|kepid|kepoi_name|kepler_name|koi_disposition|koi_pdisposition|koi_score|koi_fpflag_nt|koi_fpflag_ss|koi_fpflag_co|koi_fpflag_ec|koi_period|koi_period_err1|koi_period_err2|koi_time0bk|koi_time0bk_err1|koi_time0bk_err2|koi_impact|koi_impact_err1|koi_impact_err2|koi_duration|koi_duration_err1|koi_duration_err2|koi_depth|koi_depth_err1|koi_depth_err2|koi_prad|koi_prad_err1|koi_prad_err2|koi_teq|koi_teq_err1|koi_teq_err2|koi_insol|koi_insol_err1|koi_insol_err2|koi_model_snr|koi_tce_plnt_num|koi_tce_delivname|koi_steff|koi_steff_err1|koi_steff_err2|koi_slogg|koi_slogg_err1|koi_slogg_err2|koi_srad|koi_srad_err1|koi_srad_err2|ra|dec|koi_kepmag";

const videoGameColumns =
  "Rank|Name|Platform|Year|Genre|Publisher|NA_Sales|EU_Sales|JP_Sales|Other_Sales|Global_Sales";

const aiRepoColumns =
  "full_name|owner|repo_name|description|html_url|language|stars|forks|open_issues|size_kb|license|license_family|topics|search_topic_matched|created_at|updated_at|pushed_at|archived|visibility|repo_age_days|days_since_last_push|maintenance_status|popularity_tier|ai_category|framework_stack|deep_enrichment_applied|github_health_pct|has_readme_file|has_contributing_file|has_code_of_conduct|has_issue_template|has_license_file|releases_count|latest_release_date|release_cadence_days|dependency_manifest_found|detected_dependencies";

const pokemonFields: SchemaField[] = [
  {
    name: "pokedex_number",
    sourceColumn: "#",
    sqlType: "INTEGER",
    description: "Pokédex number from the source dataset; alternate forms may share a number.",
    example: "1",
  },
  {
    name: "name",
    sourceColumn: "Name",
    sqlType: "TEXT",
    description: "Pokémon name or form name.",
    example: "Bulbasaur",
  },
  {
    name: "type_1",
    sourceColumn: "Type 1",
    sqlType: "TEXT",
    description: "Primary elemental type.",
    example: "Grass",
  },
  {
    name: "type_2",
    sourceColumn: "Type 2",
    sqlType: "TEXT",
    description: "Secondary elemental type, when present.",
    example: "Poison",
  },
  {
    name: "total",
    sourceColumn: "Total",
    sqlType: "INTEGER",
    description: "Sum of the six base stats.",
    example: "318",
  },
  {
    name: "hp",
    sourceColumn: "HP",
    sqlType: "INTEGER",
    description: "Base hit points.",
    example: "45",
  },
  {
    name: "attack",
    sourceColumn: "Attack",
    sqlType: "INTEGER",
    description: "Base Attack stat.",
    example: "49",
  },
  {
    name: "defense",
    sourceColumn: "Defense",
    sqlType: "INTEGER",
    description: "Base Defense stat.",
    example: "49",
  },
  {
    name: "special_attack",
    sourceColumn: "Sp. Atk",
    sqlType: "INTEGER",
    description: "Base Special Attack stat.",
    example: "65",
  },
  {
    name: "special_defense",
    sourceColumn: "Sp. Def",
    sqlType: "INTEGER",
    description: "Base Special Defense stat.",
    example: "65",
  },
  {
    name: "speed",
    sourceColumn: "Speed",
    sqlType: "INTEGER",
    description: "Base Speed stat.",
    example: "45",
  },
  {
    name: "generation",
    sourceColumn: "Generation",
    sqlType: "INTEGER",
    description: "Generation number in the source dataset.",
    example: "1",
  },
  {
    name: "legendary",
    sourceColumn: "Legendary",
    sqlType: "BOOLEAN",
    description: "Whether the source marks the Pokémon as legendary.",
    example: "false",
  },
];

const keplerTypes: Record<string, string> = {};
keplerTextFields.forEach((field) => {
  keplerTypes[field] = "TEXT";
});
keplerIntegerFields.forEach((field) => {
  keplerTypes[field] = "BIGINT";
});
keplerColumns.split("|").forEach((field) => {
  const name = normalizeIdentifier(field);
  if (!keplerTypes[name]) keplerTypes[name] = "DOUBLE PRECISION";
});

const videoGameTypes: Record<string, string> = {
  rank: "INTEGER",
  name: "TEXT",
  platform: "TEXT",
  year: "INTEGER",
  genre: "TEXT",
  publisher: "TEXT",
  na_sales: "NUMERIC",
  eu_sales: "NUMERIC",
  jp_sales: "NUMERIC",
  other_sales: "NUMERIC",
  global_sales: "NUMERIC",
};

const aiRepoTypes: Record<string, string> = {};
[
  "stars",
  "forks",
  "open_issues",
  "size_kb",
  "repo_age_days",
  "days_since_last_push",
  "releases_count",
].forEach((field) => {
  aiRepoTypes[field] = "BIGINT";
});
["github_health_pct", "release_cadence_days"].forEach((field) => {
  aiRepoTypes[field] = "DOUBLE PRECISION";
});
["created_at", "updated_at", "pushed_at", "latest_release_date"].forEach(
  (field) => {
    aiRepoTypes[field] = "TIMESTAMPTZ";
  },
);
[
  "archived",
  "has_readme_file",
  "has_contributing_file",
  "has_code_of_conduct",
  "has_issue_template",
  "has_license_file",
].forEach((field) => {
  aiRepoTypes[field] = "BOOLEAN";
});

const unicornSourceColumns: Record<string, string> = {
  company: "Company",
  valuation: "Valuation ($B)",
  date_joined: "Date Joined",
  country: "Country",
  city: "City",
  industry: "Industry",
  select_investors: "Select Inverstors",
};
const unicornFields = UNICORNS_SCHEMA.map((field) => ({
  ...field,
  ...(unicornSourceColumns[field.name]
    ? { sourceColumn: unicornSourceColumns[field.name] }
    : {}),
}));

export const DATASETS: Record<DatasetId, DatasetDefinition> = {
  unicorns: {
    id: "unicorns",
    label: "Unicorn companies",
    tableName: "unicorns",
    files: ["Unicorn_Companies.csv", "unicorns.csv"],
    description:
      "Explore company valuations, industries, investors, and geography.",
    promptNotes:
      "Valuations are in billions of US dollars. select_investors is a comma-separated list (split in PostgreSQL with unnest(string_to_array(select_investors, ','))). date_joined is the date the company reached unicorn status. Standard industry values include 'Fintech', 'Internet software & services', 'E-commerce & direct-to-consumer', 'Artificial intelligence', 'Health', 'Supply chain, logistics, & delivery', 'Cybersecurity', 'Data management & analytics', 'Edtech', and 'Hardware' (source data has mixed casing like 'Artificial Intelligence' and typos like 'Finttech', so always filter industry with ILIKE).",
    fields: unicornFields,
    suggestions: [
      { category: "Geography", query: "Which countries have the most unicorn companies?" },
      { category: "Geography", query: "Compare total valuation across India, China, and the United States." },
      { category: "Valuation", query: "Show the 10 highest-valued unicorns." },
      { category: "Valuation", query: "What is the average valuation by country?" },
      { category: "Industries", query: "How many unicorns are in each industry?" },
      { category: "Industries", query: "Which industries have the highest average valuation?" },
      { category: "Investors", query: "Which investors appear most often across unicorns?" },
      { category: "Investors", query: "Which companies have the most listed investors?" },
      { category: "By year", query: "How many unicorns joined each year?" },
      { category: "By year", query: "Show unicorn valuations by year joined." },
    ],
  },
  kepler: {
    id: "kepler",
    label: "Kepler exoplanet candidates",
    tableName: "kepler_candidates",
    files: ["cumulative.csv"],
    description:
      "Investigate Kepler objects of interest, planet measurements, and host stars.",
    promptNotes:
      "koi_period is orbital period in days, koi_prad is planet radius in Earth radii, koi_teq is estimated equilibrium temperature in kelvin, and koi_steff is host-star effective temperature in kelvin. Exact koi_disposition values are 'CONFIRMED', 'CANDIDATE', and 'FALSE POSITIVE'; exact koi_pdisposition values are 'CANDIDATE' and 'FALSE POSITIVE'. Do not treat candidates as confirmed planets. False positive flags (koi_fpflag_nt, koi_fpflag_ss, koi_fpflag_co, koi_fpflag_ec) are integers 0 or 1. Columns ending in _err1 or _err2 describe measurement uncertainty. Note exact column spelling: kepoi_name (NOT kepi_name) and kepler_name.",
    fields: createFields(
      keplerColumns,
      keplerTypes,
      {
        kepid: "Kepler identifier for the target star.",
        kepoi_name: "Kepler Object of Interest identifier.",
        kepler_name: "Confirmed or validated planet name, when assigned.",
        koi_disposition: "Literature disposition: confirmed, candidate, false positive, or not dispositioned.",
        koi_pdisposition: "Disposition from the Kepler data analysis.",
        koi_score: "Confidence score for the object-of-interest disposition, from zero to one.",
        koi_period: "Estimated orbital period in days.",
        koi_prad: "Estimated planet radius in Earth radii.",
        koi_teq: "Estimated equilibrium temperature in kelvin.",
        koi_steff: "Host star effective temperature in kelvin.",
        ra: "Right ascension of the host star in degrees.",
        dec: "Declination of the host star in degrees.",
      },
      {
        kepoi_name: "K00752.01",
        kepler_name: "Kepler-227 b",
        koi_disposition: "CONFIRMED",
        koi_period: "9.488",
        koi_prad: "2.26",
        koi_teq: "793",
        koi_steff: "5455",
        ra: "291.93423",
        dec: "48.141651",
      },
    ),
    suggestions: [
      { category: "Disposition", query: "How many objects are confirmed, candidates, and false positives?" },
      { category: "Disposition", query: "Compare average disposition score (koi_score) across literature and pipeline dispositions." },
      { category: "Disposition", query: "Where do koi_disposition and koi_pdisposition disagree most often?" },
      { category: "FP flags", query: "Count objects triggering each false positive flag (not transit-like, stellar eclipse, centroid offset, ephemeris match)." },
      { category: "FP flags", query: "How many false positives trigger more than one false positive flag?" },
      { category: "Planets", query: "Show the 12 largest confirmed planets in Earth radii." },
      { category: "Planets", query: "Compare equilibrium temperature (koi_teq) against insolation flux (koi_insol) for confirmed planets." },
      { category: "Planets", query: "Show the distribution of planet sizes from Earth-sized to gas giants." },
      { category: "Orbits", query: "Which confirmed planets have the longest orbital periods?" },
      { category: "Orbits", query: "Compare orbital period (koi_period) and planet radius (koi_prad) for confirmed planets under 100 days." },
      { category: "Orbits", query: "Show confirmed planets with the deepest transit depths (koi_depth) and longest transit durations (koi_duration)." },
      { category: "Orbits", query: "Which candidates have the lowest and highest impact parameters (koi_impact)?" },
      { category: "Host stars", query: "Compare planet counts by host star effective temperature (koi_steff) range." },
      { category: "Host stars", query: "Compare stellar surface gravity (koi_slogg) and stellar radius (koi_srad) across confirmed hosts." },
      { category: "Host stars", query: "Which target stars (kepid) host the most confirmed planets?" },
      { category: "Host stars", query: "Show average Kepler magnitude (koi_kepmag) by disposition." },
      { category: "Signal", query: "Show confirmed planets with the highest transit signal-to-noise ratio (koi_model_snr)." },
      { category: "Signal", query: "Count objects by TCE planet number (koi_tce_plnt_num) and delivery name (koi_tce_delivname)." },
      { category: "Sky & errors", query: "Compare planet counts across right ascension (ra) and declination (dec) quadrants." },
      { category: "Sky & errors", query: "Which confirmed planets have the largest orbital period uncertainty (koi_period_err1) relative to period?" },
      { category: "Sky & errors", query: "Find candidates with the widest planet radius error bounds (koi_prad_err1 and koi_prad_err2)." },
      { category: "Sky & errors", query: "Show confirmed planets with the largest transit epoch uncertainty (koi_time0bk_err1)." },
    ],
  },
  "video-games": {
    id: "video-games",
    label: "Video game sales",
    tableName: "video_game_sales",
    files: ["vgsales.csv"],
    description:
      "Compare game sales by title, genre, platform, publisher, and region.",
    promptNotes:
      "All regional and global sales values are in millions of copies. year ranges from 1980 to 2020 and is null for records with an unknown release year. The source contains games with reported sales greater than 100,000 copies.",
    fields: createFields(
      videoGameColumns,
      videoGameTypes,
      {
        rank: "Overall sales rank in the source dataset.",
        year: "Release year; missing years are stored as null.",
        na_sales: "North American sales in millions of copies.",
        eu_sales: "European sales in millions of copies.",
        jp_sales: "Japanese sales in millions of copies.",
        other_sales: "Sales in other regions in millions of copies.",
        global_sales: "Worldwide sales in millions of copies.",
      },
      {
        rank: "1",
        name: "Wii Sports",
        platform: "Wii",
        year: "2006",
        genre: "Sports",
        publisher: "Nintendo",
        global_sales: "82.74",
      },
    ),
    suggestions: [
      { category: "Titles", query: "Show the 10 best-selling games worldwide with rank, platform, and global sales." },
      { category: "Titles", query: "Which game titles were released on the most different platforms?" },
      { category: "By year", query: "How did global game sales change by release year?" },
      { category: "By year", query: "Compare NA, EU, and JP sales trends by release year since 1990." },
      { category: "By year", query: "How many games have a missing release year, and what are their top titles?" },
      { category: "Platforms", query: "Which platforms have the highest total global sales?" },
      { category: "Platforms", query: "Compare average global sales per game across the top 10 platforms." },
      { category: "Platforms", query: "Count the number of released games on each platform." },
      { category: "Genres", query: "Compare total global sales by genre." },
      { category: "Genres", query: "Which genres have the highest average global sales per title?" },
      { category: "Genres", query: "Show the top 5 genres by number of games released." },
      { category: "Publishers", query: "Which 12 publishers have the highest total global sales?" },
      { category: "Publishers", query: "Compare regional sales (NA, EU, JP, Other) for the top 5 publishers." },
      { category: "Publishers", query: "Which publishers released the most games overall?" },
      { category: "Regions", query: "Which genres sell better in Japan (jp_sales) than in North America (na_sales)?" },
      { category: "Regions", query: "Show total sales share across NA, EU, JP, and Other regions." },
      { category: "Regions", query: "Compare NA sales vs JP sales for the top 50 games." },
      { category: "Regions", query: "Which games have the highest sales in Europe (eu_sales) and other regions (other_sales)?" },
    ],
  },
  "ai-engineering": {
    id: "ai-engineering",
    label: "AI engineering repositories",
    tableName: "ai_engineering_repos",
    files: ["ai_engineering_ecosystem_intelligence.csv"],
    description:
      "Explore open-source AI tools across agents, RAG, MCP, and vector search.",
    promptNotes:
      "This is an August 2026 snapshot. Stars and forks reflect repository attention, not software quality. deep_enrichment_applied is TEXT with exact values 'Yes' or 'No' (NOT boolean) — filter with deep_enrichment_applied = 'Yes' for enriched repositories. Detailed governance (github_health_pct, has_* booleans), release (releases_count, latest_release_date, release_cadence_days), and dependency fields are populated only when deep_enrichment_applied = 'Yes'. dependency_manifest_found is TEXT containing a filename ('package.json', 'pyproject.toml', 'requirements.txt'), 'none', or NULL (NOT boolean). maintenance_status values are 'Active', 'Maintained', 'Stale', 'Abandoned'. popularity_tier values are 'Emerging (<100)', 'Established (100-1k)', 'High (1k-10k)', 'Mega (10k+)'. license_family values are 'Permissive', 'Copyleft', 'Other/Unclear', 'None Declared'. visibility is 'public'. archived and has_* columns are BOOLEAN. topics, framework_stack, and detected_dependencies are semicolon-separated (';') — split in PostgreSQL with unnest(string_to_array(col, ';')).",
    fields: createFields(
      aiRepoColumns,
      aiRepoTypes,
      {
        full_name: "GitHub repository in owner/name form.",
        description: "Repository description from GitHub.",
        html_url: "URL of the GitHub repository.",
        stars: "GitHub star count at the dataset snapshot.",
        forks: "GitHub fork count at the dataset snapshot.",
        open_issues: "Open issue count at the dataset snapshot.",
        language: "Primary programming language reported by GitHub.",
        maintenance_status: "Dataset classification of repository maintenance activity.",
        ai_category: "Curated AI engineering domain classification.",
        framework_stack: "Detected frameworks associated with the repository.",
        github_health_pct: "Composite repository governance score; available for the enriched subset.",
        detected_dependencies: "Detected dependencies; available for the enriched subset.",
        deep_enrichment_applied: "TEXT ('Yes' or 'No'): whether the repository has detailed enrichment fields.",
      },
      {
        full_name: "microsoft/markitdown",
        language: "Python",
        stars: "171310",
        ai_category: "Agent/Orchestration",
        maintenance_status: "Active",
        framework_stack: "LangChain;AutoGen",
      },
    ),
    suggestions: [
      { category: "Categories", query: "Count repositories in each AI engineering category (ai_category)." },
      { category: "Categories", query: "Which search topics (search_topic_matched) return the most repositories?" },
      { category: "Categories", query: "Which individual tags in topics appear most often?" },
      { category: "Languages", query: "Which programming languages have the most AI engineering repositories?" },
      { category: "Languages", query: "Compare average stars and forks across the top 10 programming languages." },
      { category: "Popularity", query: "Show the top 12 repositories (full_name) by stars." },
      { category: "Popularity", query: "Compare stars vs forks for the top 100 repositories." },
      { category: "Popularity", query: "Count repositories by popularity tier (popularity_tier)." },
      { category: "Popularity", query: "Which active repositories have the highest open issue counts (open_issues) and largest repo sizes (size_kb)?" },
      { category: "Activity", query: "How many repositories were created (created_at) each year?" },
      { category: "Activity", query: "Compare repository counts and stars across maintenance statuses." },
      { category: "Activity", query: "Compare archived vs non-archived repository counts and visibility values." },
      { category: "Activity", query: "Compare average repo age (repo_age_days) and days since last push (days_since_last_push) by AI category." },
      { category: "Owners", query: "Which organizations or owners have the most AI engineering repositories?" },
      { category: "Owners", query: "Show the top owners ranked by total combined stars with example repo_name and description." },
      { category: "Licenses", query: "Count repositories by license family (license_family)." },
      { category: "Licenses", query: "Which specific licenses are most common among repositories with over 1,000 stars?" },
      { category: "Stack", query: "Which detected frameworks (framework_stack) appear most often in enriched repositories?" },
      { category: "Stack", query: "What share of enriched repositories have a dependency manifest (dependency_manifest_found)?" },
      { category: "Stack", query: "Which detected dependencies (detected_dependencies) appear most often?" },
      { category: "Governance", query: "Compare average GitHub health scores (github_health_pct) by AI category for enriched repositories." },
      { category: "Governance", query: "Among deeply enriched repositories (deep_enrichment_applied), what share have README, contributing, code of conduct, issue template, and license files?" },
      { category: "Releases", query: "Which enriched repositories have the most releases (releases_count) and shortest release cadence (release_cadence_days)?" },
      { category: "Releases", query: "How many enriched repositories had a latest release date (latest_release_date) each year?" },
    ],
  },
  pokemon: {
    id: "pokemon",
    label: "Pokémon stats",
    tableName: "pokemon_stats",
    files: ["Pokemon.csv"],
    description:
      "Compare Pokémon types, generations, legendary status, and base stats.",
    promptNotes:
      "Each row is a Pokémon entry from the source dataset; alternate forms can share a pokedex_number. total is the sum of hp, attack, defense, special_attack, special_defense, and speed. type_2 may be null (single-type Pokémon). generation values are integers 1 through 6. legendary is BOOLEAN (true/false).",
    fields: pokemonFields,
    suggestions: [
      { category: "Types", query: "Which primary types (type_1) have the highest average total stats?" },
      { category: "Types", query: "Compare single-type vs dual-type Pokémon counts (whether type_2 is null)." },
      { category: "Types", query: "Which secondary types (type_2) are most common?" },
      { category: "Types", query: "Show the 12 most common primary/secondary type combinations." },
      { category: "Total stats", query: "Show the 12 Pokémon with the highest total base stats." },
      { category: "Total stats", query: "Compare average total base stats across generations." },
      { category: "HP & bulk", query: "Which Pokémon have the highest HP base stat?" },
      { category: "HP & bulk", query: "Compare average Defense and Special Defense by primary type." },
      { category: "HP & bulk", query: "Compare HP vs Defense across all non-legendary Pokémon." },
      { category: "Offense", query: "Compare average Attack and Special Attack by primary type." },
      { category: "Offense", query: "Compare Attack vs Special Attack across the top 60 Pokémon by total stats." },
      { category: "Speed", query: "Which Pokémon have the highest Speed in each generation?" },
      { category: "Speed", query: "Compare average Speed across primary types." },
      { category: "Generations", query: "How many Pokémon were introduced in each generation?" },
      { category: "Generations", query: "How do average HP, Attack, and Speed change by generation?" },
      { category: "Legendary", query: "What share of Pokémon are legendary vs non-legendary?" },
      { category: "Legendary", query: "How many legendary Pokémon are there in each generation?" },
      { category: "Legendary", query: "Compare average base stats for legendary vs non-legendary Pokémon." },
      { category: "Forms", query: "Which Pokédex numbers (pokedex_number) have the most alternate forms or entries?" },
      { category: "Forms", query: "Compare Mega forms against standard Pokémon by average total stats." },
    ],
  },
};

export const DATASET_OPTIONS = Object.values(DATASETS);

export function isDatasetId(value: string): value is DatasetId {
  return Object.prototype.hasOwnProperty.call(DATASETS, value);
}

export function getDataset(datasetId: string): DatasetDefinition {
  if (!isDatasetId(datasetId)) {
    throw new Error(`Unknown dataset: ${datasetId}`);
  }
  return DATASETS[datasetId];
}

export function getDatasetSchemaSql(dataset: DatasetDefinition) {
  return `${dataset.tableName} (\n${dataset.fields
    .map(({ name, sqlType }) => `  ${name} ${sqlType}`)
    .join(",\n")}\n);`;
}
