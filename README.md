# Home Inventory Locator

Arabic RTL dark-theme dashboard to manage household items, locations, QR-based moves, and family reports.

## Features

- Password-protected login
- Dark professional dashboard with RTL layout
- Search items by code, name, or category
- Quick move with QR scanning
- Add/edit items with multi-image galleries
- Locations management (area/shelf/bin)
- Move history log
- Family reports workflow (propose, approve, reject)

## Tech Stack

- Node.js 20 + Express
- PostgreSQL (via `pg`)
- EJS templates
- Multer (image uploads)

## Required Environment Variables

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | — (required) |
| `APP_PASSWORD` | Login password | `admin123` |
| `SESSION_SECRET` | Session encryption key | auto-generated |
| `PORT` | Server port | `5000` |
| `DB_SSL` | Enable SSL for DB connection | `false` |

## Local Development

```bash
npm install
cp .env.example .env
# Edit .env with your database credentials
node server.js
```

The app runs at `http://localhost:5000`.

## Docker Deployment

### Quick Start

```bash
git clone https://github.com/<your-user>/<your-repo>.git
cd <your-repo>

# Configure environment
cp .env.example .env
# Edit .env — set APP_PASSWORD, SESSION_SECRET, POSTGRES_PASSWORD

# Build and start
docker compose up -d --build

# Verify
docker compose ps
docker compose logs -f app
```

### docker-compose.yml Services

| Service | Description |
|---|---|
| `app` | Node.js application on port 5000 |
| `db` | PostgreSQL 16 with persistent volume |

### Useful Commands

```bash
# View logs
docker compose logs -f app

# Restart app after config change
docker compose restart app

# Stop everything
docker compose down

# Stop and remove data
docker compose down -v
```

## VPS Deployment (Copy/Paste)

```bash
# 1. Clone the repo
git clone https://github.com/<your-user>/<your-repo>.git
cd <your-repo>

# 2. Create and configure .env
cp .env.example .env
nano .env
# Set: POSTGRES_PASSWORD, APP_PASSWORD, SESSION_SECRET

# 3. Generate a session secret
echo "SESSION_SECRET=$(openssl rand -hex 32)" >> .env

# 4. Build and start
docker compose up -d --build

# 5. Check status
docker compose ps
docker compose logs -f app
```

## Project Structure

```
server.js              — Express server with all routes
db.js                  — PostgreSQL pool, schema, and seed data
views/
  layout-dashboard.ejs — Dashboard layout (sidebar + topbar)
  login.ejs            — Login page
  content/             — Page partials (overview, search, item-form, etc.)
public/
  css/styles.css       — Dark theme styles
  uploads/             — Uploaded item images (gitignored)
```
