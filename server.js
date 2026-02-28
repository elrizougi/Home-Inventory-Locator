const path = require('path');
const fs = require('fs');
const express = require('express');
const session = require('express-session');
const multer = require('multer');
const dayjs = require('dayjs');
const crypto = require('crypto');
const { pool, initDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;

const UPLOAD_DIR = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

initDb().catch(err => console.error('DB init error:', err));

const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function parseId(val) {
  const n = parseInt(val, 10);
  if (isNaN(n) || n <= 0) return null;
  return n;
}

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: 'lax'
  }
}));

app.get('/login', (req, res) => {
  if (req.session.authenticated) return res.redirect('/');
  res.render('login', { error: null });
});

app.post('/login', (req, res) => {
  const { password } = req.body;
  const appPassword = process.env.APP_PASSWORD || 'admin123';
  if (password === appPassword) {
    req.session.authenticated = true;
    return res.redirect('/');
  }
  res.render('login', { error: 'كلمة المرور غير صحيحة' });
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

function requireAuth(req, res, next) {
  if (req.session && req.session.authenticated) return next();
  res.redirect('/login');
}

app.use(requireAuth);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const base = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '');
    const fname = `${base}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext || '.png'}`;
    cb(null, fname);
  }
});
const upload = multer({ storage });

function parseImages(item) {
  if (!item) return item;
  if (typeof item.images === 'string') {
    try { item.images = JSON.parse(item.images); } catch { item.images = []; }
  }
  if (!Array.isArray(item.images)) item.images = [];
  return item;
}

function statusBadge(status) {
  switch ((status || '').toUpperCase()) {
    case 'CONFIRMED': return { label: 'مؤكد', cls: 'badge-confirmed' };
    case 'UNCONFIRMED': return { label: 'غير مؤكد', cls: 'badge-unconfirmed' };
    case 'MISSING': return { label: 'مفقود', cls: 'badge-missing' };
    default: return { label: 'غير مؤكد', cls: 'badge-unconfirmed' };
  }
}

async function getLocationLabelById(id) {
  if (!id) return null;
  const { rows } = await pool.query('SELECT label FROM locations WHERE id = $1', [id]);
  return rows.length > 0 ? rows[0].label : null;
}

function reportStatusMeta(status) {
  const s = (status || '').toUpperCase();
  if (s === 'PENDING') return { label: 'قيد الانتظار', cls: 'badge-unconfirmed' };
  if (s === 'APPROVED') return { label: 'معتمد', cls: 'badge-confirmed' };
  if (s === 'REJECTED') return { label: 'مرفوض', cls: 'badge-missing' };
  return { label: status || '-', cls: 'badge-unconfirmed' };
}

app.get('/', asyncHandler(async (req, res) => {
  const { rows: [{ cnt: itemsTotal }] } = await pool.query("SELECT COUNT(*)::int AS cnt FROM items");
  const { rows: [{ cnt: itemsUnconfirmed }] } = await pool.query("SELECT COUNT(*)::int AS cnt FROM items WHERE status = 'UNCONFIRMED'");
  const { rows: [{ cnt: locationsCount }] } = await pool.query("SELECT COUNT(*)::int AS cnt FROM locations");
  const startOfDay = dayjs().startOf('day').toISOString();
  const { rows: [{ cnt: movesToday }] } = await pool.query("SELECT COUNT(*)::int AS cnt FROM moves WHERE timestamp >= $1", [startOfDay]);

  const { rows: latestItemsRaw } = await pool.query("SELECT * FROM items ORDER BY id DESC LIMIT 5");
  const latestItems = await Promise.all(latestItemsRaw.map(async i => {
    parseImages(i);
    return {
      ...i,
      location_label: await getLocationLabelById(i.location_id),
      status_info: statusBadge(i.status)
    };
  }));

  const { rows: latestMovesRaw } = await pool.query("SELECT * FROM moves ORDER BY timestamp DESC LIMIT 5");
  const latestMoves = await Promise.all(latestMovesRaw.map(async m => {
    const { rows: itemRows } = await pool.query("SELECT code FROM items WHERE id = $1", [m.item_id]);
    const { rows: locRows } = await pool.query("SELECT label FROM locations WHERE id = $1", [m.to_location_id]);
    return {
      item_code: itemRows[0]?.code || '-',
      to_label: locRows[0]?.label || '-',
      actor: m.actor || null,
      timestamp_fmt: dayjs(m.timestamp).format('YYYY-MM-DD HH:mm')
    };
  }));

  req.app.render('content/overview', { stats: { itemsTotal, itemsUnconfirmed, locations: locationsCount, movesToday }, latestItems, latestMoves }, (err, html) => {
    res.render('layout-dashboard', { title: 'نظرة عامة', active: 'overview', content: html });
  });
}));

app.get('/search', asyncHandler(async (req, res) => {
  const q = (req.query.q || '').trim();
  const { rows: items } = await pool.query("SELECT * FROM items ORDER BY id DESC");
  const results = await Promise.all(items.map(async it => {
    parseImages(it);
    return {
      ...it,
      location_label: await getLocationLabelById(it.location_id),
      status_info: statusBadge(it.status),
      last_verified_fmt: it.last_verified_at ? dayjs(it.last_verified_at).format('YYYY-MM-DD HH:mm') : '-'
    };
  }));
  const { rows: locations } = await pool.query("SELECT * FROM locations ORDER BY area, shelf, bin");
  req.app.render('content/search', { q, results, locations }, (err, html) => {
    res.render('layout-dashboard', { title: 'الأغراض', active: 'search', content: html });
  });
}));

app.get('/quick-move', (req, res) => {
  req.app.render('content/quick-move', {}, (err, html) => {
    res.render('layout-dashboard', { title: 'نقل سريع', active: 'move', content: html });
  });
});

app.post('/quick-move', asyncHandler(async (req, res) => {
  const { item_code, location_label, actor } = req.body;
  if (!item_code || !location_label) {
    return res.status(400).send('Item code and location label are required');
  }
  const { rows: itemRows } = await pool.query("SELECT * FROM items WHERE code = $1", [item_code]);
  const { rows: locRows } = await pool.query("SELECT * FROM locations WHERE label = $1", [location_label]);
  const item = itemRows[0];
  const toLoc = locRows[0];
  if (!item || !toLoc) {
    return res.status(404).send('Item or location not found');
  }
  const fromLocId = item.location_id || null;
  const nowIso = dayjs().toISOString();
  await pool.query("UPDATE items SET location_id = $1, status = 'CONFIRMED', last_verified_at = $2 WHERE id = $3", [toLoc.id, nowIso, item.id]);
  await pool.query("INSERT INTO moves (item_id, from_location_id, to_location_id, status_after, actor, timestamp) VALUES ($1,$2,$3,$4,$5,$6)",
    [item.id, fromLocId, toLoc.id, 'CONFIRMED', actor || null, nowIso]);
  res.redirect(`/search?q=${encodeURIComponent(item.code)}`);
}));

app.get('/items/new', asyncHandler(async (req, res) => {
  const { rows: locations } = await pool.query("SELECT * FROM locations ORDER BY area, shelf, bin");
  req.app.render('content/item-form', { item: null, locations }, (err, html) => {
    res.render('layout-dashboard', { title: 'إضافة غرض', active: 'add', content: html });
  });
}));

app.post('/items', upload.array('images', 10), asyncHandler(async (req, res) => {
  const { code, name_ar, category, notes, location_id, status } = req.body;
  const images = req.files ? req.files.map(f => path.join('uploads', f.filename)) : [];
  const last_verified_at = status === 'CONFIRMED' ? dayjs().toISOString() : null;
  try {
    if (!location_id) return res.status(400).send('يجب تحديد الموقع للغرض الجديد');
    const { rows: locCheck } = await pool.query("SELECT id FROM locations WHERE id = $1", [location_id]);
    if (locCheck.length === 0) return res.status(404).send('الموقع غير موجود');
    await pool.query(
      `INSERT INTO items (code, name_ar, category, notes, images, location_id, status, last_verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [code, name_ar, category || null, notes || null, JSON.stringify(images), parseInt(location_id), status || 'UNCONFIRMED', last_verified_at]
    );
    res.redirect('/search');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
}));

app.get('/items/:id/edit', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).send('Invalid item ID');
  const { rows } = await pool.query("SELECT * FROM items WHERE id = $1", [id]);
  const item = rows[0];
  if (!item) return res.status(404).send('Item not found');
  parseImages(item);
  const { rows: locations } = await pool.query("SELECT * FROM locations ORDER BY area, shelf, bin");
  req.app.render('content/item-form', { item, locations }, (err, html) => {
    res.render('layout-dashboard', { title: 'تعديل غرض', active: 'add', content: html });
  });
}));

app.post('/items/:id', upload.array('images', 10), asyncHandler(async (req, res) => {
  const { code, name_ar, category, notes, location_id, status } = req.body;
  const id = parseId(req.params.id);
  if (!id) return res.status(400).send('Invalid item ID');
  const { rows } = await pool.query("SELECT * FROM items WHERE id = $1", [id]);
  const existing = rows[0];
  if (!existing) return res.status(404).send('Item not found');
  parseImages(existing);
  let keepImages = req.body.keep_images || [];
  if (typeof keepImages === 'string') keepImages = [keepImages];
  const existingKept = existing.images.filter(img => keepImages.includes(img));
  const newImages = req.files ? req.files.map(f => path.join('uploads', f.filename)) : [];
  const images = [...existingKept, ...newImages];
  const last_verified_at = status === 'CONFIRMED' ? dayjs().toISOString() : existing.last_verified_at;
  try {
    await pool.query(
      `UPDATE items SET code=$1, name_ar=$2, category=$3, notes=$4, images=$5, location_id=$6, status=$7, last_verified_at=$8 WHERE id=$9`,
      [code, name_ar, category || null, notes || null, JSON.stringify(images), location_id ? parseInt(location_id) : null, status || 'UNCONFIRMED', last_verified_at, id]
    );
    res.redirect('/search');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
}));

app.post('/items/:id/delete-image', express.json(), asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid item ID' });
  const { image_path } = req.body;
  const { rows } = await pool.query("SELECT * FROM items WHERE id = $1", [id]);
  const item = rows[0];
  if (!item) return res.status(404).json({ error: 'Item not found' });
  parseImages(item);
  const images = item.images.filter(img => img !== image_path);
  await pool.query("UPDATE items SET images = $1 WHERE id = $2", [JSON.stringify(images), id]);
  res.json({ success: true, images });
}));

app.get('/locations', asyncHandler(async (req, res) => {
  const { rows: locations } = await pool.query("SELECT * FROM locations ORDER BY area, shelf, bin");
  req.app.render('content/locations', { locations }, (err, html) => {
    res.render('layout-dashboard', { title: 'المواقع', active: 'locations', content: html });
  });
}));

app.post('/locations/create', asyncHandler(async (req, res) => {
  const { area, shelf, bin } = req.body;
  if (!area || !shelf || !bin) return res.status(400).send('All fields required');
  const label = `${area}-${shelf}-${bin}`;
  try {
    await pool.query("INSERT INTO locations (area, shelf, bin, label) VALUES ($1,$2,$3,$4)", [area, shelf, bin, label]);
    res.redirect('/locations');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
}));

app.post('/locations/:id/update', asyncHandler(async (req, res) => {
  const { area, shelf, bin } = req.body;
  const id = parseId(req.params.id);
  if (!id) return res.status(400).send('Invalid location ID');
  const label = `${area}-${shelf}-${bin}`;
  try {
    await pool.query("UPDATE locations SET area=$1, shelf=$2, bin=$3, label=$4 WHERE id=$5", [area, shelf, bin, label, id]);
    res.redirect('/locations');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
}));

app.post('/locations/:id/delete', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).send('Invalid location ID');
  try {
    await pool.query("UPDATE items SET location_id = NULL WHERE location_id = $1", [id]);
    await pool.query("DELETE FROM locations WHERE id = $1", [id]);
    res.redirect('/locations');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
}));

app.get('/report-move', (req, res) => {
  req.app.render('content/quick-move', {}, (err, html) => {
    res.render('layout-dashboard', { title: 'بلاغ نقل للأسرة', active: 'family', content: html });
  });
});

app.post('/reports/create', asyncHandler(async (req, res) => {
  const { item_code, location_label, actor } = req.body;
  const { rows: itemRows } = await pool.query("SELECT * FROM items WHERE code = $1", [item_code]);
  const { rows: locRows } = await pool.query("SELECT * FROM locations WHERE label = $1", [location_label]);
  const item = itemRows[0];
  const loc = locRows[0];
  if (!item || !loc) return res.status(404).send('Item or location not found');
  const nowIso = dayjs().toISOString();
  await pool.query("UPDATE items SET status = 'UNCONFIRMED' WHERE id = $1", [item.id]);
  await pool.query("INSERT INTO reports (item_id, proposed_location_id, actor, timestamp, status) VALUES ($1,$2,$3,$4,$5)",
    [item.id, loc.id, actor || null, nowIso, 'PENDING']);
  res.redirect(`/search?q=${encodeURIComponent(item.code)}`);
}));

app.get('/admin/reports', asyncHandler(async (req, res) => {
  const { rows: reportsRaw } = await pool.query("SELECT * FROM reports ORDER BY timestamp DESC");
  const reports = [];
  for (const r of reportsRaw) {
    const { rows: iRows } = await pool.query("SELECT code, name_ar FROM items WHERE id = $1", [r.item_id]);
    const { rows: lRows } = await pool.query("SELECT label FROM locations WHERE id = $1", [r.proposed_location_id]);
    const meta = reportStatusMeta(r.status);
    reports.push({
      ...r,
      item_code: iRows[0]?.code || '-',
      item_name_ar: iRows[0]?.name_ar || '-',
      proposed_label: lRows[0]?.label || '-',
      status_ar: meta.label,
      status_class: meta.cls,
    });
  }
  req.app.render('content/reports', { reports }, (err, html) => {
    res.render('layout-dashboard', { title: 'بلاغات الأسرة', active: 'family', content: html });
  });
}));

app.post('/reports/:id/approve', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).send('Invalid report ID');
  const { rows } = await pool.query("SELECT * FROM reports WHERE id = $1", [id]);
  const rep = rows[0];
  if (!rep) return res.status(404).send('Report not found');
  const nowIso = dayjs().toISOString();
  await pool.query("UPDATE items SET location_id = $1, status = 'CONFIRMED', last_verified_at = $2 WHERE id = $3",
    [rep.proposed_location_id, nowIso, rep.item_id]);
  await pool.query("UPDATE reports SET status = 'APPROVED' WHERE id = $1", [id]);
  await pool.query("INSERT INTO moves (item_id, from_location_id, to_location_id, status_after, actor, timestamp) VALUES ($1,$2,$3,$4,$5,$6)",
    [rep.item_id, null, rep.proposed_location_id, 'CONFIRMED', rep.actor || null, nowIso]);
  res.redirect('/admin/reports');
}));

app.post('/reports/:id/reject', asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).send('Invalid report ID');
  const { rows } = await pool.query("SELECT * FROM reports WHERE id = $1", [id]);
  const rep = rows[0];
  if (!rep) return res.status(404).send('Report not found');
  await pool.query("UPDATE reports SET status = 'REJECTED' WHERE id = $1", [id]);
  res.redirect('/admin/reports');
}));

app.get('/history', asyncHandler(async (req, res) => {
  const { rows: movesRaw } = await pool.query("SELECT * FROM moves ORDER BY timestamp DESC LIMIT 50");
  const moves = [];
  for (const m of movesRaw) {
    const { rows: itemRows } = await pool.query("SELECT code FROM items WHERE id = $1", [m.item_id]);
    const fromL = m.from_location_id ? (await pool.query("SELECT label FROM locations WHERE id = $1", [m.from_location_id])).rows[0] : null;
    const toL = m.to_location_id ? (await pool.query("SELECT label FROM locations WHERE id = $1", [m.to_location_id])).rows[0] : null;
    moves.push({
      item_code: itemRows[0]?.code || '-',
      from_label: fromL?.label || null,
      to_label: toL?.label || null,
      status_after: m.status_after,
      actor: m.actor || null,
      timestamp_fmt: dayjs(m.timestamp).format('YYYY-MM-DD HH:mm')
    });
  }
  req.app.render('content/history', { moves }, (err, html) => {
    res.render('layout-dashboard', { title: 'السجل', active: 'history', content: html });
  });
}));

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).send('حدث خطأ في الخادم');
});

app.listen(PORT, () => {
  console.log(`Home Inventory Locator running at http://localhost:${PORT}/`);
});
