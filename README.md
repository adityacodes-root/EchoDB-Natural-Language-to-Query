# EchoDB

Natural-language querying and visualization for unicorn company data. Built with Next.js, PostgreSQL, and Gemini.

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
4. Put `Unicorn_Companies.csv` in the project root, then import it:
   ```powershell
   npm.cmd run seed
   ```
   Seeding replaces the existing `unicorns` table.
5. Start the app:
   ```powershell
   npm.cmd run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).
