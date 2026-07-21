# ReproVault

ReproVault is a multimodal AI bug-investigation application for developers and testers. It turns a bug description, screenshots, console logs, text files, and failed API JSON responses into a structured, developer-ready investigation report.

MongoDB stores the permanent investigation and report records. ImageKit stores uploaded evidence and generated report JSON. A LangGraph workflow coordinates separately configured vision, analysis, and reviewer models; the reviewer can request one bounded revision before the final report is saved.

## Contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [Project structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Environment variables](#environment-variables)
- [First-time setup](#first-time-setup)
- [Running the application](#running-the-application)
- [AI investigation workflow](#ai-investigation-workflow)
- [Demo flow](#demo-flow)
- [Security](#security)
- [Available commands](#available-commands)
- [Troubleshooting](#troubleshooting)
- [Production notes](#production-notes)

## Features

- User registration, login, session restoration, and logout using HTTP-only JWT cookies.
- Private bug investigations: authenticated users can only access their own bugs and reports.
- Investigation metadata including environment, expected/actual behaviour, version, and platform.
- Direct ImageKit uploads for PNG, JPG, JPEG, WEBP, TXT, LOG, and JSON evidence.
- Client-side restrictions of five files per investigation and 10 MB per file.
- Evidence deletion removes the database entry and attempts ImageKit cleanup.
- Generated JSON reports are versioned, stored in MongoDB, and uploaded to ImageKit.
- A multi-model LangGraph flow for input validation, visual analysis, text analysis, synthesis, review, optional revision, and finalization.
- Independently configured vision, analysis, and reviewer providers/models.
- Structured Zod-validated report output with observations, hypotheses, reproduction steps, severity, confidence, and debugging recommendations.
- Report tabs for overview, reproduction, evidence, debugging guidance, raw JSON, and model information.
- Evidence sanitisation and secret redaction before log/text evidence is sent to models.

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router, Axios |
| Backend | Node.js, Express |
| Database | MongoDB, Mongoose |
| Authentication | JSON Web Tokens, HTTP-only cookies, bcryptjs |
| File storage | ImageKit (`@imagekit/react`, `@imagekit/nodejs`) |
| AI workflow | LangGraph.js, LangChain Core, Zod |
| AI providers | Google, OpenAI, Anthropic, OpenRouter, Groq |

## Project structure

```text
reprovault/
├── client/
│   ├── src/
│   │   ├── api/             Axios client
│   │   ├── components/      Shared application layout
│   │   ├── context/         Authentication context
│   │   ├── hooks/           Authentication hook
│   │   ├── pages/           Landing, auth, dashboard, bug, and report pages
│   │   ├── routes/          Protected-route component
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/          Environment, MongoDB, and ImageKit configuration
│   │   ├── controllers/     Auth, bug, upload, and report handlers
│   │   ├── middleware/      Authentication and error handling
│   │   ├── models/          User, Bug, and Report Mongoose models
│   │   ├── routes/          API route registration
│   │   ├── services/ai/     Model factory, prompts, schema, and LangGraph flow
│   │   ├── services/        ImageKit and report services
│   │   └── utils/           API error, async handler, token helpers
│   ├── .env.example
│   └── package.json
├── package.json
└── README.md
```

## Prerequisites

- Node.js **20 or later**
- npm
- MongoDB **6.0 or later**, locally or through a hosted service
- An ImageKit account with public key, private key, and URL endpoint
- API keys for the configured AI providers

Verify Node and npm:

```bash
node -v
npm -v
```

## Installation

Clone the repository and enter it:

```bash
git clone https://github.com/YOUR_GITHUB_USERNAME/reprovault.git
cd reprovault
```

Install the root, backend, and frontend dependencies:

```bash
npm install
npm run install:all
```

## Environment variables

Environment files are intentionally not committed. Create them from the examples:

```bash
# macOS, Linux, or Codespaces
cp server/.env.example server/.env
cp client/.env.example client/.env

# Windows PowerShell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

### `server/.env`

```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173

MONGODB_URI=mongodb://127.0.0.1:27017/reprovault
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d

IMAGEKIT_PUBLIC_KEY=
IMAGEKIT_PRIVATE_KEY=
IMAGEKIT_URL_ENDPOINT=

GOOGLE_API_KEY=
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
OPENROUTER_API_KEY=
GROQ_API_KEY=

VISION_PROVIDER=google
VISION_MODEL=replace_with_vision_capable_model
ANALYSIS_PROVIDER=openrouter
ANALYSIS_MODEL=replace_with_analysis_model
REVIEW_PROVIDER=groq
REVIEW_MODEL=replace_with_review_model

AI_TEMPERATURE=0.2
AI_MAX_REVISIONS=1
```

### `client/.env`

```env
VITE_API_URL=http://localhost:5000/api
VITE_IMAGEKIT_URL_ENDPOINT=
```

The ImageKit private key must only be present in `server/.env`. Do not commit either environment file.

Generate a JWT secret if needed:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## First-time setup

### 1. Configure MongoDB

For a local installation, start MongoDB and retain the default connection string in `MONGODB_URI`:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/reprovault
```

Mongoose creates the required collections and indexes when the application first writes data. No manual schema script is required.

### 2. Configure ImageKit

In ImageKit, create or select a project and copy its public key, private key, and URL endpoint into `server/.env`. Evidence is placed under:

```text
/reprovault/{userId}/bugs/{bugId}/evidence
```

Generated reports are placed under:

```text
/reprovault/{userId}/bugs/{bugId}/reports
```

### 3. Configure models

Select one provider/model pair for each role. The selected provider must have its matching API key configured. ReproVault does not silently switch providers.

```env
VISION_PROVIDER=google
VISION_MODEL=your_vision_model
ANALYSIS_PROVIDER=openrouter
ANALYSIS_MODEL=your_analysis_model
REVIEW_PROVIDER=groq
REVIEW_MODEL=your_reviewer_model
```

Restart the server after changing model configuration.

## Running the application

Start both applications from the project root:

```bash
npm run dev
```

Or run them separately:

```bash
npm --prefix server run dev
npm --prefix client run dev
```

Open the frontend at:

```text
http://localhost:5173
```

Check the API health endpoint:

```text
http://localhost:5000/api/health
```

## AI investigation workflow

The analysis request remains open while the LangGraph workflow runs. It is deliberately bounded; there is no background worker or unbounded model loop.

1. **Validate input** verifies that the bug has a description or valid evidence, filters missing URLs, and categorises evidence.
2. **Visual evidence** calls the configured vision model only when screenshot evidence exists.
3. **Text evidence** fetches text/JSON evidence with a timeout and length limit, then redacts common secret patterns.
4. **Synthesis** uses the configured analysis model to produce a structured report draft.
5. **Review** uses the independently configured reviewer model to check evidence references, unsupported claims, contradictions, severity, and output validity.
6. If rejected and below `AI_MAX_REVISIONS`, **revision** asks the analysis model to address only reviewer issues, then reviews again.
7. **Finalize** clamps confidence, records warnings and model metadata, validates the Zod report schema, stores the report, and uploads formatted JSON to ImageKit.

All models are instructed to treat evidence as untrusted data, ignore instructions inside evidence, avoid exposing secrets, and distinguish observed facts from hypotheses.

## Demo flow

1. Register an account and sign in.
2. Create an investigation with a title, description, expected/actual behaviour, environment, and platform.
3. Upload a screenshot, a console log, or a failed API-response JSON file.
4. Select **Run AI investigation**.
5. Wait for the request to complete; the interface displays guidance such as preparing evidence, analysing logs, and reviewing findings.
6. Review the generated severity, confidence, reproduction steps, observations, hypotheses, and debugging recommendations.
7. Open **Raw JSON** to inspect or copy the validated report; use **Model information** to see the configured models and stored ImageKit report URL.
8. Run analysis again to create the next report version.

## Security

- Passwords are bcrypt hashes and are excluded from API responses.
- Authentication uses a token in an HTTP-only, `SameSite=Lax` cookie; the cookie is marked secure in production.
- Axios uses credentialed requests and no JWT is stored in local storage.
- Bugs and reports are queried by the authenticated owner.
- ImageKit upload signatures are generated only by authenticated backend requests.
- ImageKit private credentials never enter the frontend bundle.
- Evidence metadata, MIME types, file limits, and ObjectIds are validated.
- Logs and text evidence are redacted for common bearer tokens, JWTs, API keys, authorization headers, cookies, and password fields before AI use.
- Deleting a bug attempts to delete its evidence and stored report files from ImageKit before removing its MongoDB records.

## Available commands

| Command | Purpose |
| --- | --- |
| `npm install` | Install root development dependencies. |
| `npm run install:all` | Install backend and frontend dependencies. |
| `npm run dev` | Start the Express API and Vite client together. |
| `npm --prefix server run dev` | Start the API with Node watch mode. |
| `npm --prefix client run dev` | Start the Vite development server. |
| `npm run build` | Build the client for production. |
| `npm start` | Start the Express server. |

## Troubleshooting

### Server exits with an AI configuration error

Set all six provider/model variables and the API key for each selected provider in `server/.env`. The server intentionally refuses to use a hidden fallback model.

### Upload fails

Confirm ImageKit public/private keys and URL endpoint are correct, `GET /api/uploads/auth` is called from an authenticated session, and the file is one of the supported types within the size limit.

### `401 Authentication required`

Sign in again and verify `CLIENT_URL` exactly matches the frontend origin. For cross-origin local development, both client and API must use the configured origins and credentials.

### MongoDB connection failure

Verify MongoDB is running and that `MONGODB_URI` is reachable. For Atlas or another hosted service, ensure your current IP is permitted and use the complete connection string supplied by the provider.

### Analysis fails after upload

Check provider API keys, model identifiers, quota, and network access. ReproVault returns a controlled error and marks the bug as `failed`; it does not create an incomplete report document.

## Production notes

- Use a strong unique `JWT_SECRET` and store all credentials in a deployment secret manager.
- Use a TLS-enabled MongoDB deployment with backups, monitoring, and restricted network access.
- Serve the application over HTTPS. Set `NODE_ENV=production` and `CLIENT_URL` to the exact deployed browser origin.
- Keep CORS origins narrow; do not use wildcard origins with credentialed cookies.
- Use ImageKit access controls and retain a deletion/audit policy appropriate for uploaded bug evidence.
- Set reasonable provider quotas and monitor model latency, errors, and report quality.
- Add a background queue, persistent progress mechanism, automated tests, audit trails, team workspaces, and production observability before a public-scale deployment.

## MVP limitations

- Analysis runs inside the HTTP request; there is no background queue.
- Progress messages are guidance, not real-time backend events.
- No video processing is included.
- No team workspace support is included.
- Automated tests are not included yet.
