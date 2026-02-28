# Home Inventory Locator

A mobile-first Arabic RTL dashboard to manage household items and locations. Features a dark, professional theme with enterprise structure.

## Architecture

- **Runtime**: Node.js 20
- **Framework**: Express.js
- **Template Engine**: EJS
- **Database**: NeDB (embedded, file-based — stored in `data/`)
- **File Uploads**: Multer (multiple images per item, stored in `public/uploads/`)

## Project Structure

```
server.js              — Main Express server, all routes
views/
  layout-dashboard.ejs — Main layout with sidebar + header
  content/             — Page content partials (overview, search, item-form, etc.)
public/
  css/styles.css       — Dark theme styles (modal, lightbox, responsive)
  uploads/             — Uploaded item images
data/                  — NeDB database files (locations.db, items.db, moves.db, reports.db)
```

## Features

- Search page shows all items by default, with search filtering
- Add item via modal popup (on search page)
- Edit items on dedicated page
- Multiple image upload per item with gallery lightbox viewer
- Quick item move with QR scanning support
- Locations management (area/shelf/bin hierarchy)
- Move history log
- Family reports workflow (propose moves, admin approves/rejects)

## Data Model

- Items store images as `images` array (list of paths). Legacy `image_path` string is auto-normalized.
- `normalizeImages()` helper ensures backward compatibility.

## Running

- Port: 5000
- Workflow command: `node server.js`
- The app auto-seeds locations and sample items on first run

## Deployment

- Target: autoscale
- Run: `node server.js`
