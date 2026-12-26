# EchoDB

Natural-language querying and visualization across selected datasets. Built with Next.js, PostgreSQL, and Gemini.

## Setup

Requirements: Node.js 18+, PostgreSQL, and a Google AI Studio API key.

1. Install dependencies:
   ```powershell
   npm.cmd ci
   ```
2. Create a PostgreSQL database named `echodb`.
3. Configure local environment:
   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```
   Set `GOOGLE_GENERATIVE_AI_API_KEY` and your PostgreSQL credentials.
4. Put the CSV files for all five datasets in the project root:
   - `Unicorn_Companies.csv` (or `unicorns.csv`)
   - `cumulative.csv`
   - `vgsales.csv`
   - `ai_engineering_ecosystem_intelligence.csv`
   - `Pokemon.csv`

   Validate the files without connecting to PostgreSQL:
   ```powershell
   npm.cmd run seed -- --validate
   ```
   The dataset selector includes all five sources; all dataset CSVs are required by the seed command. Run the importer:
   ```powershell
   npm.cmd run seed
   ```
   One transaction replaces all five imported dataset tables together. CSV files are ignored by Git; do not commit the raw data.
5. Start the app:
   ```powershell
   npm.cmd run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).
   
### Dataset Credits

- **Kepler Exoplanets:** [NASA / Kaggle](https://www.kaggle.com/datasets/nasa/kepler-exoplanet-search-results) (CC0).
- **Video Game Sales:** [GregorySmith / Kaggle](https://www.kaggle.com/datasets/gregorut/videogamesales) (License unknown).
- **AI Engineering Repositories:** [Mansi Aggarwal / Kaggle](https://www.kaggle.com/datasets/mansiaggarwal88/ai-engineering-github-repositories) (CC BY 4.0).
- **Pokémon Stats:** [ABCDS / Kaggle](https://www.kaggle.com/datasets/abcsds/pokemon).
- **Unicorn Companies:** [Deep Contractor / Kaggle](https://www.kaggle.com/datasets/deepcontractor/unicorn-companies-dataset).