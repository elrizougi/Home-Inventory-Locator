const path = require('path');
const fs = require('fs');
const express = require('express');
const multer = require('multer');
const dayjs = require('dayjs');
const Datastore = require('nedb-promises');

const app = express();
const PORT = process.env.PORT || 5000;

const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = {
  locations: Datastore.create({ filename: path.join(DATA_DIR, 'locations.db'), autoload: true }),
  items: Datastore.create({ filename: path.join(DATA_DIR, 'items.db'), autoload: true }),
  moves: Datastore.create({ filename: path.join(DATA_DIR, 'moves.db'), autoload: true }),
  reports: Datastore.create({ filename: path.join(DATA_DIR, 'reports.db'), autoload: true }),
};

async function initDb() {
  const countLocations = await db.locations.count({});
  if (countLocations === 0) {
    const areas = ['HOME-STORE', 'HOME-OFFICE', 'HOME-LIVING', 'HOME-BED', 'HOME-CAR'];
    const docs = [];
    for (const area of areas) {
      for (let s = 1; s <= 2; s++) {
        for (let b = 1; b <= 3; b++) {
          const shelf = `S${s}`;
          const bin = `B${String(b).padStart(2, '0')}`;
          const label = `${area}-${shelf}-${bin}`;
          docs.push({ area, shelf, bin, label, created_at: dayjs().toISOString() });
        }
      }
    }
    await db.locations.insert(docs);
  }

  const countItems = await db.items.count({});
  if (countItems === 0) {
    const sampleLoc = await db.locations.findOne({ label: 'HOME-STORE-S1-B01' });
    const now = dayjs().toISOString();
    await db.items.insert([
      { code: 'ITM-000001', name_ar: 'مفك براغي', name_en: 'Screwdriver', category: 'Tools', notes: '', barcode: '123456789012', images: [], location_id: sampleLoc?._id || null, status: 'CONFIRMED', last_verified_at: now },
      { code: 'ITM-000002', name_ar: 'شاحن هاتف', name_en: 'Phone Charger', category: 'Electronics', notes: '', barcode: null, images: [], location_id: sampleLoc?._id || null, status: 'UNCONFIRMED', last_verified_at: null },
      { code: 'ITM-000003', name_ar: 'كتاب رواية', name_en: 'Novel Book', category: 'Books', notes: 'طبعة قديمة', barcode: null, images: [], location_id: null, status: 'MISSING', last_verified_at: null },
    ]);
  }
}

initDb().catch(err => console.error(err));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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

function normalizeImages(item) {
  if (!item) return item;
  if (item.images && Array.isArray(item.images)) return item;
  if (item.image_path) {
    item.images = [item.image_path];
  } else {
    item.images = [];
  }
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
  const row = await db.locations.findOne({ _id: id });
  return row ? row.label : null;
}

function reportStatusMeta(status) {
  const s = (status || '').toUpperCase();
  if (s === 'PENDING') return { label: 'قيد الانتظار', cls: 'badge-unconfirmed' };
  if (s === 'APPROVED') return { label: 'معتمد', cls: 'badge-confirmed' };
  if (s === 'REJECTED') return { label: 'مرفوض', cls: 'badge-missing' };
  return { label: status || '-', cls: 'badge-unconfirmed' };
}

app.get('/', async (req, res) => {
  const itemsTotal = await db.items.count({});
  const itemsUnconfirmed = await db.items.count({ status: 'UNCONFIRMED' });
  const locationsCount = await db.locations.count({});
  const startOfDay = dayjs().startOf('day').toISOString();
  const movesToday = await db.moves.count({ timestamp: { $gte: startOfDay } });
  const latestItemsRaw = await db.items.find({}).sort({ _id: -1 }).limit(5);
  const latestItems = await Promise.all(latestItemsRaw.map(async i => {
    normalizeImages(i);
    return {
      ...i,
      location_label: await getLocationLabelById(i.location_id),
      status_info: statusBadge(i.status)
    };
  }));
  const latestMovesRaw = await db.moves.find({}).sort({ timestamp: -1 }).limit(5);
  const latestMoves = await Promise.all(latestMovesRaw.map(async m => {
    const item = await db.items.findOne({ _id: m.item_id });
    const toL = await db.locations.findOne({ _id: m.to_location_id });
    return { item_code: item?.code || '-', to_label: toL?.label || '-', actor: m.actor || null, timestamp_fmt: dayjs(m.timestamp).format('YYYY-MM-DD HH:mm') };
  }));
  req.app.render('content/overview', { stats: { itemsTotal, itemsUnconfirmed, locations: locationsCount, movesToday }, latestItems, latestMoves }, (err, html) => {
    res.render('layout-dashboard', { title: 'نظرة عامة', active: 'overview', content: html });
  });
});

app.get('/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  let items = [];
  if (q) {
    const byCode = await db.items.findOne({ code: q });
    const byBarcode = await db.items.findOne({ barcode: q });
    if (byCode) {
      items = [byCode];
    } else if (byBarcode) {
      items = [byBarcode];
    } else {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      items = await db.items.find({ $or: [{ name_ar: regex }, { name_en: regex }] }).sort({ name_ar: 1 });
    }
  } else {
    items = await db.items.find({}).sort({ _id: -1 });
  }
  const results = await Promise.all(items.map(async it => {
    normalizeImages(it);
    return {
      ...it,
      id: it._id,
      location_label: await getLocationLabelById(it.location_id),
      status_info: statusBadge(it.status),
      last_verified_fmt: it.last_verified_at ? dayjs(it.last_verified_at).format('YYYY-MM-DD HH:mm') : '-'
    };
  }));
  const locations = await db.locations.find({}).sort({ area: 1, shelf: 1, bin: 1 });
  req.app.render('content/search', { q, results, locations }, (err, html) => {
    res.render('layout-dashboard', { title: 'الأغراض', active: 'search', content: html });
  });
});

app.get('/quick-move', (req, res) => {
  req.app.render('content/quick-move', {}, (err, html) => {
    res.render('layout-dashboard', { title: 'نقل سريع', active: 'move', content: html });
  });
});

app.post('/quick-move', async (req, res) => {
  const { item_code, location_label, actor } = req.body;
  if (!item_code || !location_label) {
    return res.status(400).send('Item code and location label are required');
  }
  const item = await db.items.findOne({ $or: [{ code: item_code }, { barcode: item_code }] });
  const toLoc = await db.locations.findOne({ label: location_label });
  if (!item || !toLoc) {
    return res.status(404).send('Item or location not found');
  }
  const fromLocId = item.location_id || null;
  const nowIso = dayjs().toISOString();
  await db.items.update({ _id: item._id }, { $set: { location_id: toLoc._id, status: 'CONFIRMED', last_verified_at: nowIso } });
  await db.moves.insert({ item_id: item._id, from_location_id: fromLocId, to_location_id: toLoc._id, status_after: 'CONFIRMED', actor: actor || null, timestamp: nowIso });
  res.redirect(`/search?q=${encodeURIComponent(item.code)}`);
});

app.get('/items/new', async (req, res) => {
  const locations = await db.locations.find({}).sort({ area: 1, shelf: 1, bin: 1 });
  req.app.render('content/item-form', { item: null, locations }, (err, html) => {
    res.render('layout-dashboard', { title: 'إضافة غرض', active: 'add', content: html });
  });
});

app.post('/items', upload.array('images', 10), async (req, res) => {
  const { code, name_ar, name_en, category, notes, barcode, location_id, status } = req.body;
  const images = req.files ? req.files.map(f => path.join('uploads', f.filename)) : [];
  const last_verified_at = status === 'CONFIRMED' ? dayjs().toISOString() : null;
  try {
    if (!location_id) return res.status(400).send('يجب تحديد الموقع للغرض الجديد');
    const loc = await db.locations.findOne({ _id: location_id });
    if (!loc) return res.status(404).send('الموقع غير موجود');
    await db.items.insert({ code, name_ar, name_en: name_en || null, category: category || null, notes: notes || null, barcode: barcode || null, images, location_id, status: status || 'UNCONFIRMED', last_verified_at });
    res.redirect('/search');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
});

app.get('/items/:id/edit', async (req, res) => {
  const item = await db.items.findOne({ _id: req.params.id });
  if (!item) return res.status(404).send('Item not found');
  normalizeImages(item);
  const locations = await db.locations.find({}).sort({ area: 1, shelf: 1, bin: 1 });
  req.app.render('content/item-form', { item, locations }, (err, html) => {
    res.render('layout-dashboard', { title: 'تعديل غرض', active: 'add', content: html });
  });
});

app.post('/items/:id', upload.array('images', 10), async (req, res) => {
  const { code, name_ar, name_en, category, notes, barcode, location_id, status } = req.body;
  const id = req.params.id;
  const existing = await db.items.findOne({ _id: id });
  if (!existing) return res.status(404).send('Item not found');
  normalizeImages(existing);
  let keepImages = req.body.keep_images || [];
  if (typeof keepImages === 'string') keepImages = [keepImages];
  const existingKept = existing.images.filter(img => keepImages.includes(img));
  const newImages = req.files ? req.files.map(f => path.join('uploads', f.filename)) : [];
  const images = [...existingKept, ...newImages];
  const last_verified_at = status === 'CONFIRMED' ? dayjs().toISOString() : existing.last_verified_at;
  try {
    await db.items.update({ _id: id }, { $set: { code, name_ar, name_en: name_en || null, category: category || null, notes: notes || null, barcode: barcode || null, images, location_id: location_id || null, status: status || 'UNCONFIRMED', last_verified_at } });
    res.redirect('/search');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
});

app.post('/items/:id/delete-image', express.json(), async (req, res) => {
  const id = req.params.id;
  const { image_path } = req.body;
  const item = await db.items.findOne({ _id: id });
  if (!item) return res.status(404).json({ error: 'Item not found' });
  normalizeImages(item);
  const images = item.images.filter(img => img !== image_path);
  await db.items.update({ _id: id }, { $set: { images } });
  res.json({ success: true, images });
});

app.get('/locations', async (req, res) => {
  const locations = await db.locations.find({}).sort({ area: 1, shelf: 1, bin: 1 });
  req.app.render('content/locations', { locations }, (err, html) => {
    res.render('layout-dashboard', { title: 'المواقع', active: 'locations', content: html });
  });
});

app.post('/locations/create', async (req, res) => {
  const { area, shelf, bin } = req.body;
  if (!area || !shelf || !bin) return res.status(400).send('All fields required');
  const label = `${area}-${shelf}-${bin}`;
  try {
    await db.locations.insert({ area, shelf, bin, label, created_at: dayjs().toISOString() });
    res.redirect('/locations');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
});

app.post('/locations/:id/update', async (req, res) => {
  const { area, shelf, bin } = req.body;
  const id = req.params.id;
  const label = `${area}-${shelf}-${bin}`;
  try {
    await db.locations.update({ _id: id }, { $set: { area, shelf, bin, label } });
    res.redirect('/locations');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
});

app.post('/locations/:id/delete', async (req, res) => {
  const id = req.params.id;
  try {
    await db.locations.remove({ _id: id }, {});
    await db.items.update({ location_id: id }, { $set: { location_id: null } }, { multi: true });
    res.redirect('/locations');
  } catch (e) {
    res.status(400).send(`Error: ${e.message}`);
  }
});

app.get('/report-move', (req, res) => {
  req.app.render('content/quick-move', {}, (err, html) => {
    res.render('layout-dashboard', { title: 'بلاغ نقل للأسرة', active: 'family', content: html });
  });
});

app.post('/reports/create', async (req, res) => {
  const { item_code, location_label, actor } = req.body;
  const item = await db.items.findOne({ $or: [{ code: item_code }, { barcode: item_code }] });
  const loc = await db.locations.findOne({ label: location_label });
  if (!item || !loc) return res.status(404).send('Item or location not found');
  const nowIso = dayjs().toISOString();
  await db.items.update({ _id: item._id }, { $set: { status: 'UNCONFIRMED' } });
  await db.reports.insert({ item_id: item._id, proposed_location_id: loc._id, actor: actor || null, timestamp: nowIso, status: 'PENDING' });
  res.redirect(`/search?q=${encodeURIComponent(item.code)}`);
});

app.get('/admin/reports', async (req, res) => {
  const reportsRaw = await db.reports.find({}).sort({ timestamp: -1 });
  const reports = [];
  for (const r of reportsRaw) {
    const i = await db.items.findOne({ _id: r.item_id });
    const l = await db.locations.findOne({ _id: r.proposed_location_id });
    const meta = reportStatusMeta(r.status);
    reports.push({
      ...r,
      item_code: i?.code || '-',
      item_name_ar: i?.name_ar || '-',
      proposed_label: l?.label || '-',
      status_ar: meta.label,
      status_class: meta.cls,
    });
  }
  req.app.render('content/reports', { reports }, (err, html) => {
    res.render('layout-dashboard', { title: 'بلاغات الأسرة', active: 'family', content: html });
  });
});

app.post('/reports/:id/approve', async (req, res) => {
  const id = req.params.id;
  const rep = await db.reports.findOne({ _id: id });
  if (!rep) return res.status(404).send('Report not found');
  const nowIso = dayjs().toISOString();
  await db.items.update({ _id: rep.item_id }, { $set: { location_id: rep.proposed_location_id, status: 'CONFIRMED', last_verified_at: nowIso } });
  await db.reports.update({ _id: id }, { $set: { status: 'APPROVED' } });
  await db.moves.insert({ item_id: rep.item_id, from_location_id: null, to_location_id: rep.proposed_location_id, status_after: 'CONFIRMED', actor: rep.actor || null, timestamp: nowIso });
  res.redirect('/admin/reports');
});

app.post('/reports/:id/reject', async (req, res) => {
  const id = req.params.id;
  const rep = await db.reports.findOne({ _id: id });
  if (!rep) return res.status(404).send('Report not found');
  await db.reports.update({ _id: id }, { $set: { status: 'REJECTED' } });
  res.redirect('/admin/reports');
});

app.get('/history', async (req, res) => {
  const movesRaw = await db.moves.find({}).sort({ timestamp: -1 }).limit(50);
  const moves = [];
  for (const m of movesRaw) {
    const item = await db.items.findOne({ _id: m.item_id });
    const fromL = m.from_location_id ? await db.locations.findOne({ _id: m.from_location_id }) : null;
    const toL = m.to_location_id ? await db.locations.findOne({ _id: m.to_location_id }) : null;
    moves.push({
      item_code: item?.code || '-',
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
});

app.listen(PORT, () => {
  console.log(`Home Inventory Locator running at http://localhost:${PORT}/`);
});
