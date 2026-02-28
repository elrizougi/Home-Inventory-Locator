# Home Inventory Locator (Arabic RTL, Dark Dashboard)

Modern Arabic RTL dashboard to manage household items and locations. Calm dark theme with enterprise structure.

## Features
- Dark, professional dashboard with right sidebar
- Search by code/barcode/name
- Quick move (with QR scanning)
- Add/Edit items with image upload
- Locations management and history
- Family reports workflow

## Tech
- Node.js + Express
- NeDB (embedded)
- EJS templates

## Develop
```bash
# Windows PowerShell
C:\Progra~1\nodejs\npm.cmd install
C:\Progra~1\nodejs\node.exe server.js
```

## Structure
- views/layout-dashboard.ejs — reusable layout (sidebar + header + content)
- views/content/* — page content (overview, search, forms, tables)
- public/css/styles.css — dark theme and utilities

## GitHub
1) Initialize and commit:
```bash
git init
git add .
git commit -m "Initial commit: Home Inventory Locator dark dashboard"
git branch -M main
```
2) Add remote and push:
```bash
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```
