# Home Inventory Locator

A mobile-first Arabic RTL dashboard to manage household items and locations. Features a dark, professional theme with enterprise structure.

## Architecture

- **Runtime**: Node.js 20
- **Framework**: Express.js
- **Template Engine**: EJS
- **Database**: NeDB (embedded, file-based — stored in `data/`)
- **File Uploads**: Multer (stored in `public/uploads/`)

## Project Structure

```
server.js              — Main Express server, all routes
views/
  layout-dashboard.ejs — Main layout with sidebar + header
  content/             — Page content partials (overview, search, item-form, etc.)
public/
  css/styles.css       — Dark theme styles
  uploads/             — Uploaded item images
data/                  — NeDB database files (locations.db, items.db, moves.db, reports.db)
```

## Features

- Search items by code, barcode, or name (Arabic/English)
- Quick item move with QR scanning support
- Add/Edit items with image upload
- Locations management (area/shelf/bin hierarchy)
- Move history log
- Family reports workflow (propose moves, admin approves/rejects)

## Running

- Port: 5000
- Workflow command: `node server.js`
- The app auto-seeds locations and sample items on first run

## Deployment

- Target: autoscale
- Run: `node server.js`
