# CruiseClean Dispatch Bot

Discord-based cleaning logistics platform for managing 50+ cleaners in Austin (multi-city ready).

## Features

- **Wave Distribution** — 3-wave priority system (top 20% → 60% → all) with timed claim windows
- **Emergency Dispatch** — Skip waves, Elite tier first, automatic surge pay
- **Claim System** — Button-based claiming with 15-minute confirmation timer
- **Rating Engine** — Per-job scoring (0-100), rolling 20-job average, auto tier promotion
- **Discipline System** — Automated no-show detection and tiered suspensions
- **Payout Engine** — Weekly auto-generated payout reports with approval workflow
- **Dispatch Dashboard** — Real-time stats: open/claimed/late jobs, revenue, no-show alerts
- **Audit Trail** — Every action logged for dispute resolution
- **Anti-Gaming** — Photo timestamp validation, random audits, duplicate detection
- **Multi-City Ready** — City-tagged data, per-city channels, zero code changes to expand

## Slash Commands

### Cleaner Commands
| Command | Description |
|---------|-------------|
| `/register-cleaner` | Register as a cleaner |
| `/cleaner-profile` | View your profile |
| `/cleaner-status` | Set active/inactive |
| `/my-jobs` | View your active jobs |

### Job Commands (Dispatch Manager)
| Command | Description |
|---------|-------------|
| `/create-job` | Create and auto-distribute a job |
| `/cancel-job` | Cancel a job |
| `/reassign-job` | Unassign and re-distribute |
| `/flag-job` | Flag a job, pause payment |

### Dispatch Commands (Dispatch Manager)
| Command | Description |
|---------|-------------|
| `/dashboard` | View dispatch dashboard |
| `/payout-report` | View/approve weekly payouts |
| `/audit-log` | Query the audit trail |
| `/suspend-cleaner` | Suspend/reactivate a cleaner |

## Setup

### Prerequisites
- Node.js 18+
- PostgreSQL database
- Discord Bot Token (from [Discord Developer Portal](https://discord.com/developers/applications))

### 1. Clone & Install
```bash
git clone <your-repo-url>
cd CruiseCleanDispatchBot
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
# Edit .env with your values
```

### 3. Database Setup
```bash
npx prisma migrate dev --name init
npx prisma generate
```

### 4. Register Slash Commands
```bash
npm run deploy-commands
```

### 5. Run
```bash
npm start
```

## Discord Server Setup

Create these channels:
- `#available-jobs-austin` (and future cities)
- `#job-photo-submissions`
- `#dispatch-alerts`
- `#dispatch-payouts`
- `#audit-log`

Create the role:
- `Dispatch Manager` — assign to your dispatch team

## Deploy to Render.com

1. Push to GitHub
2. In Render dashboard → **New Blueprint Instance**
3. Connect your repo → Render reads `render.yaml`
4. Set `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID` in environment
5. Deploy

The blueprint creates both the worker service and PostgreSQL database.

## Architecture

```
src/
├── index.js              # Bot entry, client setup
├── config.js             # Environment configuration
├── db.js                 # Prisma client
├── commands/             # Slash commands (cleaner, job, dispatch)
├── engines/              # Core business logic
│   ├── distribution.js   # 3-wave distribution
│   ├── claim.js          # Reservation + confirmation
│   ├── rating.js         # Scoring + rolling average
│   ├── discipline.js     # No-show + auto-suspension
│   ├── payout.js         # Weekly payout generation
│   └── emergency.js      # Emergency/surge dispatch
├── events/               # Discord event handlers
├── services/             # DB access layer
├── scheduler/            # Cron jobs
└── utils/                # Embeds, permissions, constants
```
