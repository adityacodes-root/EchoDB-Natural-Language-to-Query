# EchoDB

Ask questions in plain English, run SQL against PostgreSQL, and inspect the query and chart behind the answer.

Live at [echodb.ad1tya.me](https://echodb.ad1tya.me).

## Screenshots

![EchoDB home screen in dark mode](docs/screenshots/home.png)

![Query results table with search, filters, SQL viewer, and CSV/JSON export](docs/screenshots/results.png)

## What it does

- Turns natural-language questions into PostgreSQL queries using Gemini (`gemini-2.5-flash`), with SQL auto-repair if a generated query hits a recoverable DB error.
- Ships with 5 seeded datasets (~58k rows total) you can switch between right away.
- Lets you upload your own CSV or connect an external PostgreSQL database (e.g., Supabase, Neon, or your own Postgres instance) with encrypted session credentials and table selection.
- Gives each visitor an isolated sandbox schema (`ws_<id>`) so writes (`INSERT` / `UPDATE` / `DELETE`) can be tested safely and reset without affecting anyone else. Write queries always ask for confirmation first.
- Shows results in a paginated table with client-side search, column filtering, sorting, CSV/JSON export, and auto-suggested Recharts visualizations.
- Includes follow-up chat with query context and a schema explorer.

## Architecture

The app runs on AWS (`ap-south-1`), provisioned with Terraform and deployed via GitHub Actions OIDC.

```mermaid
flowchart TB
  User["Users"] -->|"HTTPS"| DNS["DNS"]
  DNS -->|"TLS 1.3"| ALB

  subgraph AWS["AWS Account (ap-south-1)"]
    subgraph VPC["VPC (10.0.0.0/16)"]
      subgraph Pub["Public Subnets (2 AZs)"]
        ALB["Application Load Balancer\nACM TLS · 80 -> 443"]
        ECS["ECS Fargate Spot\n1 task · 0.25 vCPU / 1 GB\nSG: port 3000 from ALB only"]
        Seed["One-shot Seed Task\nECS RunTask"]
      end

      subgraph Priv["Private Subnets (2 AZs)"]
        RDS[("RDS PostgreSQL 16\ndb.t4g.micro · gp3 encrypted\nSG: port 5432 from App only")]
      end
    end

    subgraph Platform["Storage, Secrets & Observability"]
      ECR["Amazon ECR\napp & seed repos · keep last 3"]
      S3Seed[("S3 Seed Bucket\nprivate · AES-256")]
      SSM["SSM Parameter Store\nSecureString secrets"]
      CW["CloudWatch\n7-day logs · CPU & 5xx alarms"]
      Budget["AWS Budgets\nmonthly cost alert"]
    end

    OIDC["IAM Role\nGitHub OIDC (no static keys)"]
  end

  subgraph CICD["CI/CD & External"]
    GHA["GitHub Actions\ntests · build · deploy"]
    Gemini["Gemini API"]
  end

  ALB -->|"port 3000"| ECS
  ECS -->|"TLS · port 5432"| RDS
  ECS -->|"HTTPS"| Gemini
  ECS --> CW
  ECR -->|"pull image"| ECS
  ECR -->|"pull image"| Seed
  SSM -.->|"inject secrets"| ECS
  SSM -.->|"inject DB creds"| Seed
  S3Seed -->|"sync CSVs"| Seed
  Seed -->|"import 58k rows"| RDS
  GHA -->|"AssumeRoleWithWebIdentity"| OIDC
  OIDC -->|"push images"| ECR
  OIDC -->|"rolling deploy"| ECS
```

## Running locally

The easiest way is Docker Compose. You'll need Docker and a Gemini API key.

1. Copy `.env.example` to `.env` and fill in `GOOGLE_GENERATIVE_AI_API_KEY`, `POSTGRES_PASSWORD`, and `WORKSPACE_SECRET`.
2. Put the five dataset CSVs in the project root:
   - [`Unicorn_Companies.csv`](https://www.kaggle.com/datasets/deepcontractor/unicorn-companies-dataset)
   - [`cumulative.csv`](https://www.kaggle.com/datasets/nasa/kepler-exoplanet-search-results)
   - [`vgsales.csv`](https://www.kaggle.com/datasets/gregorut/videogamesales)
   - [`ai_engineering_ecosystem_intelligence.csv`](https://www.kaggle.com/datasets/mansiaggarwal88/ai-engineering-github-repositories)
   - [`Pokemon.csv`](https://www.kaggle.com/datasets/abcsds/pokemon)
3. Start Postgres, seed all five tables, and boot the app:
   ```bash
   docker compose up --build -d
   ```
   The app runs on `http://localhost:3001` by default (override with `APP_PORT` in `.env`).

If you prefer running without Docker, install Node.js 22+ and PostgreSQL, run `npm ci`, `npm run seed -- --validate`, `npm run seed`, and `npm run dev`.

## Deployment & CI/CD

Terraform lives under `infra/`:

- `infra/bootstrap` — creates the S3 state bucket (run once).
- `infra/modules/{vpc,database,app}` — networking, private RDS, ALB, ECS, ECR, S3 seed bucket, SSM, alarms, and monthly budget alert.
- `infra/envs/prod` — prod wiring and the GitHub Actions OIDC deploy role (`cicd.tf`).

Two workflows live in `.github/workflows/`:

- `terraform.yml` — runs `terraform fmt -check` and `terraform validate` on PRs and pushes touching `infra/`.
- `deploy.yml` — on pushes to `main`, runs typechecking and unit tests, assumes the AWS role via OIDC (no static access keys), pushes both `app` and `seed` images to ECR, and rolls the ECS service.

To test infra changes before merging, open a PR and run `terraform plan` against `infra/envs/prod`.

## Dataset credits

- **Kepler Exoplanets:** [NASA / Kaggle](https://www.kaggle.com/datasets/nasa/kepler-exoplanet-search-results)
- **Video Game Sales:** [GregorySmith / Kaggle](https://www.kaggle.com/datasets/gregorut/videogamesales)
- **AI Engineering Repositories:** [Mansi Aggarwal / Kaggle](https://www.kaggle.com/datasets/mansiaggarwal88/ai-engineering-github-repositories)
- **Pokémon Stats:** [ABCDS / Kaggle](https://www.kaggle.com/datasets/abcsds/pokemon)
- **Unicorn Companies:** [Deep Contractor / Kaggle](https://www.kaggle.com/datasets/deepcontractor/unicorn-companies-dataset)
