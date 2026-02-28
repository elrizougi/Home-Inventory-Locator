# Home Inventory Locator

A mobile-first Arabic RTL dashboard to manage household items and locations. Features a dark, professional theme with enterprise structure.

## Architecture

- **Runtime**: Node.js 20
- **Framework**: Express.js
- **Template Engine**: EJS
- **Database**: PostgreSQL (via `pg` package, using Replit's built-in PostgreSQL)
- **File Uploads**: Multer (multiple images per item, stored in `public/uploads/`)

## Project Structure

```
server.js              — Main Express server, all routes
db.js                  — PostgreSQL connection pool, schema creation, and seed data
views/
  layout-dashboard.ejs — Main layout with sidebar + header
  content/             — Page content partials (overview, search, item-form, etc.)
public/
  css/styles.css       — Dark theme styles (modal, lightbox, responsive)
  uploads/             — Uploaded item images
```

## Database Schema

PostgreSQL tables:
- `locations` (id, area, shelf, bin, label, created_at)
- `items` (id, code, name_ar, category, notes, images JSONB, location_id FK, status, last_verified_at, created_at)
- `moves` (id, item_id FK, from_location_id FK, to_location_id FK, status_after, actor, timestamp)
- `reports` (id, item_id FK, proposed_location_id FK, actor, timestamp, status)

## Authentication

- Password-protected login page at `/login`
- Password stored in `APP_PASSWORD` environment variable (default: `admin123`)
- Sessions managed via `express-session` with 7-day cookie expiry
- Logout available from sidebar menu
- All routes except `/login` require authentication

## Features

- Search page shows all items by default, with live client-side filtering
- Add item via modal popup (on search page)
- Edit items on dedicated page
- Multiple image upload per item with gallery lightbox viewer
- Quick item move with QR scanning support
- Locations management (area/shelf/bin hierarchy) with live search
- Move history log
- Family reports workflow (propose moves, admin approves/rejects)

## Data Model

- Items store images as JSONB array of file paths
- `parseImages()` helper ensures proper array parsing from JSONB

## Running

- Port: 5000
- Workflow command: `node server.js`
- The app auto-seeds locations and sample items on first run
- Requires `DATABASE_URL` environment variable (provided by Replit PostgreSQL)

## Deployment

- Target: autoscale
- Run: `node server.js`
