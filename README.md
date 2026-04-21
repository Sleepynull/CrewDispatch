# CrewDispatch Bot

Discord-based workforce dispatch platform for managing 50+ workers across multiple cities.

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

### Worker Commands
| Command | Description |
|---------|-------------|
| `/register-worker` | Register as a worker |
| `/worker-profile` | View your profile |
| `/worker-status` | Set active/inactive |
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
| `/suspend-worker` | Suspend/reactivate a worker |

## Setup

### Prerequisites
- Node.js 18+
- PostgreSQL database
- Discord Bot Token

### 1. Create a Discord Application
1. Go to the [Discord Developer Portal](https://discord.com/developers/applications)
2. Click **New Application** → name it (e.g. "CrewDispatch") → Create
3. Go to the **Bot** tab → click **Reset Token** → copy and save the token (`DISCORD_TOKEN`)
4. On the same **Bot** tab, enable these **Privileged Gateway Intents**:
   - Server Members Intent
   - Message Content Intent
5. Go to the **OAuth2** tab → copy the **Client ID** (`CLIENT_ID`)
6. To generate a bot invite link: **OAuth2 → URL Generator** → select scopes `bot` + `applications.commands` → select permissions: `Send Messages`, `Embed Links`, `Read Message History`, `Use Slash Commands` → copy the generated URL and open it in your browser to add the bot to your server
7. In Discord, right-click your server name → **Copy Server ID** (`GUILD_ID`). If you don't see this option, enable Developer Mode in Discord Settings → Advanced.

### 2. Clone & Install
```bash
git clone https://github.com/Sleepynull/CrewDispatch.git
cd CrewDispatch
npm install
```

### 3. Configure Environment
```bash
cp .env.example .env
```
Edit `.env` and fill in your values:
```
DISCORD_TOKEN=your_bot_token
CLIENT_ID=your_client_id
GUILD_ID=your_server_id
DATABASE_URL=postgresql://user:password@host:5432/dbname
```

### 4. Database Setup
```bash
npx prisma migrate dev --name init
npx prisma generate
```

### 5. Register Slash Commands
```bash
npm run deploy-commands
```

### 6. Run
```bash
npm start
```

## Discord Server Setup

Create these channels in your Discord server:
- `#available-jobs-<city>` (e.g. `#available-jobs-dallas`, one per city)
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
├── commands/             # Slash commands (worker, job, dispatch)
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
