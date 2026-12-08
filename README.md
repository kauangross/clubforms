# ClubForms — MVP base

First working version of ClubForms: athlete wellness form, storage in PostgreSQL, staff panel, read-only details, soft delete, per-response export in FHIR R4, and an athlete history page with charts and pain alerts (Python + Pandas).

> **Important:** this version is a development base. The panel has no authentication or authorization. Use only fictional data in an isolated local environment. Do not enter real health data in this version.

## 1. Stack

- Node.js 22 or later
- Express 4
- EJS, HTML, CSS and JavaScript
- PostgreSQL 17
- `pg` for database access
- FHIR R4 JSON export built from the stored data
- Python 3.9 or later with Pandas and psycopg, for the pain alerts (`analytics/`)

## 2. Local requirements

- **Node.js 22 or later** (check with `node -v`). On macOS: `brew install node@22` or the installer from nodejs.org.
- **npm** (comes with Node.js).
- **Python 3.9 or later**, for the pain alerts on the athlete history page (check with `python3 --version`). On macOS: `brew install python` or the installer from python.org.
- **Docker Desktop** installed and **running**. The PostgreSQL database runs inside it; you don't need to install PostgreSQL on your machine.

## 3. How to run

The project has two parts that run separately:

| Part | Where it runs | How to start it |
|---|---|---|
| PostgreSQL 17 database | `clubforms-db` container in Docker | `docker compose up -d --wait db` |
| Application (Node/Express) | Terminal | `npm run dev` |

**`npm run dev` does not start the database.** The database must already be running; see section 3.3.

### 3.1 First time

With Docker Desktop running:

```bash
git clone https://github.com/kauangross/clubforms.git
cd clubforms
cp .env.example .env              # creates the local configuration
npm ci                            # installs the exact dependencies from package-lock.json
docker compose up -d --wait db    # pulls the image and starts the database (waits until it is ready)
npm run db:migrate                # creates the tables
npm run db:seed:demo              # body region catalogue + 5 fictional athletes
npm run dev                       # starts the application
```

Open:

- Form: http://localhost:3000
- Staff panel: http://localhost:3000/admin

When `ClubForms disponível em http://localhost:3000` appears in the terminal, the application is ready. With `npm run dev`, it restarts automatically whenever a `.js` file is saved.

### 3.2 Day to day

```bash
docker compose up -d --wait db    # makes sure the database is running (does nothing if it already is)
npm run dev
```

After a `git pull` with changes from the team, also run:

```bash
npm ci                 # if package-lock.json changed
npm run db:migrate     # applies new migrations; ones already applied are skipped
```

### 3.3 Does the database start on its own?

Partly. The container is set to `restart: unless-stopped`:

- After it is created the first time, the database **comes back on its own** whenever Docker Desktop is opened, including after a computer restart.
- The database **does not come back on its own** if Docker Desktop is closed or if you stopped it with `docker compose stop`.
- Running `docker compose up -d --wait db` before `npm run dev` is always safe: if the database is already running, the command does nothing.

To check whether the database is running:

```bash
docker compose ps      # STATUS should show "healthy"
```

### 3.4 Stop, restart and reset

| Action | Command | Is the data kept? |
|---|---|---|
| Stop the application | `Ctrl + C` in the `npm run dev` terminal | Yes |
| Stop the database | `docker compose stop` | Yes |
| Remove the database container | `docker compose down` | Yes (kept in the volume) |
| **Delete the whole database** and start over | `docker compose down -v` | **No**: deletes every response and athlete |

After deleting with `down -v`, run `docker compose up -d --wait db`, `npm run db:migrate` and `npm run db:seed:demo` again.

To open an SQL terminal in the database (no need to install PostgreSQL on the Mac):

```bash
docker compose exec db psql -U clubforms -d clubforms
```

### 3.5 Database port: 5433

The Docker database uses port **5433** on the computer (inside the container it is still 5432). This way it does not conflict with another PostgreSQL already installed on the default port 5432, for example through Homebrew or Postgres.app.

The port appears in two places, which must match:

- `docker-compose.yml`: `"5433:5432"`
- `.env`: `DATABASE_URL=postgres://clubforms:clubforms_dev@localhost:5433/clubforms`

### 3.6 Common problems

| Message | Cause | What to do |
|---|---|---|
| `ports are not available ... address already in use` | Another program is already using the database port | Find it with `lsof -nP -iTCP:5433 -sTCP:LISTEN`; stop it or change the port in both places from section 3.5 |
| `password authentication failed for user "clubforms"` | `DATABASE_URL` points to another PostgreSQL (usually the wrong port in `.env`) | Check that the port in `.env` matches `docker-compose.yml` |
| `connect ECONNREFUSED` | The database is not running | Open Docker Desktop and run `docker compose up -d --wait db` |
| `Cannot connect to the Docker daemon` | Docker Desktop is closed | Open Docker Desktop and wait for it to start |
| `As tabelas do ClubForms não existem neste banco` | Migrations not applied | `npm run db:migrate` |
| `Catálogo de regiões corporais incompleto` | Body region catalogue not loaded | `npm run db:seed` |
| `No players registered` on the form | There are no athletes in the database | `npm run db:seed:demo` or register athletes (section 3.7) |
| `app crashed` in nodemon after fixing `.env` | nodemon does not reload `.env` | Stop with `Ctrl + C` and run `npm run dev` again |

### 3.7 Initial data and registering athletes

There are three seed commands:

| Command | What it loads | When to use it |
|---|---|---|
| `npm run db:seed` | Only the body region catalogue (required) | Any environment, including one with real athletes |
| `npm run db:seed:demo` | Catalogue + five fictional athletes | Development and demonstration |
| `npm run db:seed:history` | Catalogue, fictional athletes and 4 weeks of fictional responses | Demonstrating the athlete history (section 8.3) |

On startup, the server checks that the tables exist and that the region catalogue is complete. If something is missing, it does not start and shows the command to run (`npm run db:migrate` or `npm run db:seed`).

The database scripts use the same connection as the application, including `DB_SSL=true` for databases that require SSL.

The demo seed includes five fictional names (`Demo Athlete 01`, etc.) so the form can be tested. They do not represent real athletes. To register athletes manually, open the SQL terminal (`docker compose exec db psql -U clubforms -d clubforms`) and run:

```sql
INSERT INTO atleta (nome) VALUES
  ('Player Name 1'),
  ('Player Name 2');
```

Do not run the demo examples on a database with real data without reviewing the seeds.

On the form, athletes are listed in alphabetical order. Since a player identifies himself only by name, the database does not accept two **active** athletes with the same name (ignoring upper/lower case and leading/trailing spaces). For players with the same name, make the registered name different, for example `Gabriel Silva (2005)`.

## 4. Implemented flows

1. **Form (`GET /`)**: player selection, date shown in the browser, wellness indicators and localized pain.
2. **Submission (`POST /responses`)**: server-side validation, then the submission and its answers are saved in a single transaction. If the submission is rejected, the form comes back (HTTP 422) with everything that was filled in, including the pain grades, and with the full list of errors.
3. **Staff panel (`GET /admin`)**: lists every active submission, with no filters, pagination or defined sorting.
4. **Details (`GET /admin/responses/:id`)**: shows the name, the date/time and the answers, read only.
5. **Soft delete (`POST /admin/responses/:id/delete`)**: fills in `deleted_at`; the data and related items stay in the database.
6. **FHIR (`GET /api/fhir/export/:id`)**: downloads a single Bundle. Deleted responses cannot be exported through this route.
7. **FHIR Questionnaire (`GET /api/fhir/questionnaire`)**: returns the questionnaire definition.
8. **Athlete history (`GET /admin/atletas/:id`)**: charts of the last 4 weeks of answers and pain alerts (section 8).

There is no route for editing a response.

**Language:** the whole interface is in English: pages, questions, error messages, body region names (which come from the database), the Python analysis alerts and the text of the exported FHIR. Dates appear in the `Dec 7, 2026` format. On a database created before this change, run `npm run db:seed:demo` (or `npm run db:seed:history`) once: the seed updates the region names and renames the old demo athletes to `Demo Athlete 01`…`05`, keeping their responses.

## 5. Wellness form

The first version uses the questions and scales described in the project's base document:

| Question | Type / scale used in this base |
|---|---|
| How is your recovery? | Integer, 1–10 |
| How many hours did you sleep last night? | Decimal number, 1–10, decimals allowed (e.g. 5.5) |
| How good was your sleep? | Integer, 1–7 |
| What is your stress level today? | Integer, 1–7 |
| What is your muscle fatigue level? | Integer, 1–7 |
| What is your hydration level? | Integer, 1–8 |
| Localized pain | Multiple choice among the 39 regions; “0 – No pain” is exclusive; “Other” requires a description |
| Pain grade | Integer, 1–10 for each selected region |

The sleep hours scale was kept as 1–10 because that is how it appears in the document provided, although the value is stored as a number of hours. Confirm this rule with the reference form before closing the production version.

The catalogue contains 39 regions transcribed from the base document, plus the `NONE` (0 – No pain) and `OTHER` (Other) options.

Making every field required, and requiring at least one pain option, were adopted as initial assumptions so that every submission is complete; the reference document does not specify which fields are required. Confirm these rules with the original form before production.

## 6. Database

### 6.1 How the schema is created

The schema is not created by hand: it lives in versioned SQL files in `database/migrations/` and is applied with:

```bash
npm run db:migrate
```

| Migration | What it creates |
|---|---|
| `001_initial_schema.sql` | The 5 ClubForms tables, foreign keys, indexes, validation rules and the trigger that makes "No pain" exclusive |
| `002_atleta_nome_unico.sql` | Index that prevents two **active** athletes with the same name. If the database already has repeated names, the migration stops and lists them |

The `scripts/migrate.js` script records each applied file in the `schema_migrations` table. When run again, only new files are applied. All pending migrations run in **a single transaction**: if one fails, none is applied.

The region catalogue and the fictional athletes are **not** part of the schema; they are data loaded by `npm run db:seed` / `npm run db:seed:demo` (section 3.7).

### 6.2 Tables

```mermaid
erDiagram
    atleta ||--o{ resposta_questionario : "submits"
    resposta_questionario ||--|{ resposta_pergunta : "has 6 answers"
    resposta_questionario ||--|{ resposta_dor : "has 1 or more regions"
    regiao_corporal ||--o{ resposta_dor : "is marked in"
```

**`atleta`** (athlete): the players, used in the form's selection field and as the reference for the FHIR `Patient`.

| Column | Type | Notes |
|---|---|---|
| `id` | UUID | Primary key, generated by the database |
| `nome` | VARCHAR(120) | Name. Required, cannot be empty; unique among active athletes (case and leading/trailing spaces ignored) |
| `ativo` | BOOLEAN | Active. Defaults to `TRUE`; only active athletes appear on the form |
| `created_at` | TIMESTAMPTZ | Registration date |

**`regiao_corporal`** (body region): catalogue of the club's 39 regions and the special options.

| Column | Type | Notes |
|---|---|---|
| `codigo` | VARCHAR(10) | Primary key: `1`–`22`, `A`–`R` (no `K`), `NONE` (0 – No pain), `OTHER` (Other) |
| `nome` | VARCHAR(120) | Display name |
| `tipo` | VARCHAR(20) | `regiao` (region), `sem_dor` (no pain) or `outro` (other) |
| `ativa` | BOOLEAN | Reserved; today the form uses the list in `backend/src/config/pain-regions.js` |

**`resposta_questionario`** (submission): one record per form submission. The same athlete can have many.

| Column | Type | Notes |
|---|---|---|
| `id` | UUID | Primary key; also the id of the `QuestionnaireResponse` in FHIR |
| `atleta_id` | UUID | Reference to `atleta` |
| `questionnaire_version` | VARCHAR(20) | Form version used in the submission (currently `1.0.0`) |
| `submitted_at` | TIMESTAMPTZ | Official submission time, generated by the database |
| `deleted_at` | TIMESTAMPTZ | Filled in by the soft delete; `NULL` = active response |

**`resposta_pergunta`** (answer): the 6 wellness answers of each submission.

| Column | Type | Notes |
|---|---|---|
| `id` | BIGINT | Auto-generated primary key |
| `resposta_id` | UUID | Reference to `resposta_questionario` |
| `question_code` | VARCHAR(100) | `recovery`, `sleep_hours`, `sleep_quality`, `stress`, `muscular_fatigue` or `hydration` |
| `answer_value` | JSONB | Numeric value answered (e.g. `8`, `7.5`) |

Each question appears only once per submission (`UNIQUE (resposta_id, question_code)`).

**`resposta_dor`** (pain report): one row per region selected in the submission.

| Column | Type | Notes |
|---|---|---|
| `id` | BIGINT | Auto-generated primary key |
| `resposta_id` | UUID | Reference to `resposta_questionario` |
| `regiao_codigo` | VARCHAR(10) | Reference to `regiao_corporal` |
| `intensidade` | SMALLINT | Grade from 1 to 10; empty when the option is `NONE` |
| `descricao_outro` | TEXT | Required when the option is `OTHER`; empty otherwise |

Each region appears only once per submission (`UNIQUE (resposta_id, regiao_codigo)`).

**`schema_migrations`**: internal record of applied migrations (`filename`, `applied_at`). Do not edit by hand.

### 6.3 Rules enforced by the database

Even if the application has a bug, the database rejects:

- **"No pain" together with another region** in the same submission (trigger `trg_validar_exclusividade_sem_dor`, checked at `COMMIT`; the whole submission is rolled back).
- **A grade outside 1–10**, a grade on "No pain", or "Other" without a description (`CHECK resposta_dor_intensidade_valida`).
- **A region that is not in the catalogue** (foreign key to `regiao_corporal`).
- **Physically deleting** a submission that has answers, an athlete who has submissions, or a region already in use (`ON DELETE RESTRICT`).
- **Two active athletes with the same name** (index `atleta_nome_ativo_unico`).

What is **not** enforced by the database, only by the application:

- That each submission has the 6 questions and at least one pain row (validated in `backend/src/validators/submission.validator.js`).
- That the `answer_value` values are within the scales.
- That responses are not edited: there is no edit route, but the database accepts an `UPDATE` run directly in SQL.

### 6.4 Inspecting the schema

```bash
docker compose exec db psql -U clubforms -d clubforms
```

Inside psql:

```text
\dt                       -- lists the tables
\d resposta_dor           -- columns, keys, indexes, rules and triggers of a table
SELECT * FROM schema_migrations;   -- migrations already applied
\q                        -- quits
```

### 6.5 Creating a new migration

1. Create a file in `database/migrations/` with the **next number** and a short description, for example `003_add_athlete_position.sql`. Files are applied in alphabetical order, hence the 3-digit number.
2. Write the SQL. Prefer commands that do not break if run twice (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`).
3. Run `npm run db:migrate` and check with `\d <table>`.
4. Commit the file together with the code that depends on it. Whoever updates the project runs `npm run db:migrate` (section 3.2).

**Never edit a migration that has already been applied** (on any team member's machine): the script will not run it again, and the databases would end up different. To fix something, create a new migration.

### 6.6 Questionnaire and soft delete

The form definition is versioned in the code (`backend/src/config/questionnaire.js`), and the FHIR definition is generated in `backend/src/services/fhir/questionnaire.resource.js`. Since there is a single static definition, no editable questionnaire table was created.

Deleting a response updates `resposta_questionario.deleted_at`. The list, the details page and the FHIR export only read responses with `deleted_at IS NULL`. The `resposta_pergunta` and `resposta_dor` rows stay in the database. Restoring a response from the interface was not implemented.

## 7. FHIR R4

The endpoint generates FHIR R4 JSON in a `Bundle` of type `collection`, including:

- `Patient` with a pseudonymized identifier derived from the athlete's UUID (the athlete's name is not included in the exported Patient resource);
- `Questionnaire` with the questions and options, the scale of each question (`minValue`/`maxValue` extensions) and the pain rules (`enableWhen`: grade required unless “No pain”, description required only for “Other”);
- `QuestionnaireResponse` with the answers of the submission, with the athlete as `author` and `source` (self-report);
- `Observation` for recovery, sleep, sleep quality, stress, fatigue, hydration and each painful region, all with `valueQuantity` in UCUM (`h` or `{score}`) and the athlete as `performer`. “No pain” produces grade 0 with no `bodySite`;
- local `CodeSystem`s for the indicators and the body regions. Each indicator's code is the same in the question (`Questionnaire.item.code`) and in the `Observation` generated from it, as in SDC extraction; the scale is documented in `concept.definition`.

The pain grade uses the LOINC code `72514-3` (in the `pain-intensity` item and in the pain Observations), as in the base document. Body regions use the club's local codes; mapping them to SNOMED CT is still pending semantic validation.

The ids of the `Bundle` and of the `Observation`s are deterministic (UUID v5 derived from the response id): exporting the same response more than once produces the same ids, and only `Bundle.timestamp` changes. The id of each `CodeSystem` is the last part of its canonical URL, so the `fullUrl` ends in `/CodeSystem/<id>`.

This application implements an **export layer**; it is not a complete FHIR server. The generated structure still needs to be checked with the official HL7 FHIR R4 validator before it can be presented as formally validated.

## 8. Athlete history and pain analysis (Python + Pandas)

The **Athlete history** page (`/admin/atletas/:id`) shows a player's answers from the last 4 weeks. It opens from the player's name or the "History" button in the staff panel, and from the "View athlete history" button on a response's details page. It contains:

- **Pain alerts** from the last 14 days, calculated by the Python analysis (section 8.2);
- **Answers over time**: one chart per question, each on its own scale;
- **Pain over time**: a heat map with the grade of each region on each answered day;
- **Weekly recovery**: the average per week, highlighting a week well below the athlete's usual level.

The charts are built by Node directly from the responses (`backend/src/services/athlete-history.service.js`) and drawn as SVG, with no external libraries. The alerts and the highlighted weeks come from the data science component: when the page opens, the server runs `analytics/historico.py` (`backend/src/services/analytics.service.js`), which reads the database with Pandas and returns JSON.

### 8.1 Setting up Python (once)

In the project root:

```bash
python3 -m venv .venv
source .venv/bin/activate          # on Windows: .venv\Scripts\activate
pip install -r analytics/requirements.txt
```

The virtual environment avoids the `externally-managed-environment` error of the Python installed by Homebrew. The server finds `.venv` on its own, without activating it; to use another Python, set `PYTHON_BIN` in `.env`. If Python or the dependencies are missing, the page still opens with the charts and shows a notice in place of the alerts.

### 8.2 Pain rules

The rules count responses (days on which the athlete answered), not calendar days. If the athlete answered more than once on the same day, the last submission counts.

| Rule | Fires when |
|---|---|
| Recurrence | the region appears in 3 or more of the last 7 responses |
| Persistence | the region appears in 5 responses in a row |
| Worsening | the region's grade rises over 3 responses in a row (e.g. 3 → 4 → 6) |
| Intensity | grade 7 or more in any response |
| Spread | 2 or more new regions within 3 responses in a row; a region is new if it did not appear in the previous 14 days |

An alert appears if the rule held on some day in the last 14 days. "No pain" counts as a response with no region. "Other" is free text and only counts for the intensity rule. The thresholds are in `Parametros`, in `analytics/sinais.py`.

For weekly recovery, a week is highlighted when its average is 1.5 standard deviations below the athlete's usual level (the average of earlier responses, with a minimum deviation of 1 point and at least 5 responses).

To check an athlete's analysis without opening the page: `python3 analytics/historico.py --atleta <id>` (with `.venv` activated).

### 8.3 Demonstration

`npm run db:seed:history` creates responses for the last 4 weeks (up to yesterday, no Sundays) for the demo athletes, with one scenario per rule:

| Athlete | Scenario | Expected alerts |
|---|---|---|
| Demo Athlete 01 | Right calf in 5 responses in a row and getting worse; recovery dropping | Persistence, worsening, recurrence and highlighted week |
| Demo Athlete 02 | Lower back that comes and goes; grade 8 on the left adductor | Recurrence and intensity |
| Demo Athlete 03 | Two new regions in consecutive responses | Spread |
| Demo Athlete 04 | Mild, isolated pains | None |
| Demo Athlete 05 | No pain | None |

To show the flow live, submit today's form for "Demo Athlete 05" with one region at grade 7 or more, then open his history: an intensity alert appears with today's date.

Running the command again replaces only the responses it created; the ones submitted through the form stay in the database. The script does not run with `NODE_ENV=production`.

### 8.4 Tests and limitations

```bash
npm run test:analytics     # Python rules (unittest)
npm test                   # includes the history page tests
```

The tests cover each rule, including the cases where it must not fire, the weekly recovery, how the charts are built, and the page with and without Python. They show that the analysis does what was defined, but they do not measure whether the alerts are clinically right, because the project data is fictional. Validating the rules with real athlete data, or with a public dataset such as PMData, is future work.

The page shows health data (sensitive personal data under the LGPD) and, like the rest of the panel, does not have a login yet.

## 9. Routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/` | Home page / form |
| POST | `/responses` | Validate and store a submission |
| GET | `/admin` | List of active responses |
| GET | `/admin/responses/:id` | Read-only details |
| GET | `/admin/atletas/:id` | Athlete history with charts and alerts |
| POST | `/admin/responses/:id/delete` | Soft delete |
| GET | `/api/fhir/questionnaire` | FHIR definition of the questionnaire |
| GET | `/api/fhir/export/:id` | FHIR R4 Bundle for one response |

## 10. Folder structure

```text
clubforms/
├── analytics/                  # Pain analysis (Python + Pandas)
│   ├── historico.py            # Called by the server: returns an athlete's alerts as JSON
│   ├── sinais.py               # The five pain rules
│   ├── recuperacao.py          # Weekly recovery
│   ├── dados.py                # PostgreSQL queries
│   └── tests/                  # Analysis tests (unittest)
├── backend/
│   └── src/
│       ├── config/             # Database, questions and pain catalogue
│       ├── controllers/        # HTTP controllers
│       ├── middlewares/        # Errors and 404
│       ├── repositories/       # PostgreSQL queries and persistence
│       ├── routes/             # Web and FHIR routes
│       ├── services/           # Business rules and FHIR export
│       ├── validators/         # Submission validation
│       ├── views/              # EJS templates
│       └── public/             # Browser CSS and JavaScript
├── database/
│   ├── migrations/             # Database structure
│   └── seeds/                  # Catalogue and fictional athletes
├── scripts/                    # Migrations, seeds and demo history
├── tests/                      # Automated tests
├── docker-compose.yml
├── .env.example
└── README.md
```

## 11. Available tests

```bash
npm test
```

The tests check the submission rules (scales, exclusive “No pain”, grade per region and “Other”) and the structure of the exported Bundle (codes, scales, pain rules, authorship and stable ids). They do not replace integration tests with PostgreSQL or the official FHIR validation.

The pain analysis tests are in Python and run separately, with `npm run test:analytics` (section 8.4).

`tests/submission.http.test.js` submits the form through the real Express parser (`application/x-www-form-urlencoded`), with persistence replaced by a mock, and does not need a database. It covers submissions with numeric region codes.

The grade of each region is sent in a flat field `painIntensity_<code>` (e.g. `painIntensity_7`, `painIntensity_A`, `painIntensity_OTHER`). Do not use `painIntensities[<code>]`: with brackets, the Express parser turns numeric codes into array indexes, and the grade is lost.

## 12. Out of scope / next steps

- Authentication and role-based authorization; today the panel is open to anyone who reaches the route.
- An admin screen for registering athletes; for now, athletes are added through the database or the seed.
- A formal policy for data retention and permanent deletion.
- Validating the Bundle with the HL7 validator, and interoperability tests.
- End-to-end integration tests with PostgreSQL.
- Ingesting GPS vest data (IoT). The pain analysis uses only the form responses.
- Validating the pain rules with real data.
- A dedicated mobile layout.
- Audit logs and CSRF protection for write operations.

The original project document lists wearables/IoT as a requirement and a risk. This base does not ingest GPS vest data, following the initial scope of building the four MVP flows first. It is worth agreeing on this priority with the professor so the grading criteria are not affected.
