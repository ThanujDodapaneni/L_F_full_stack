const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'lost_and_found.db');

const ALLOWED_TYPES = new Set(['lost', 'found']);
const ALLOWED_CATEGORIES = [
  'Electronics',
  'ID & Cards',
  'Books & Notes',
  'Keys & Wallets',
  'Accessories',
  'Bags & Clothing',
  'Other'
];

/**
 * Initializes the SQLite database connection, schema, and one-time sample seed data.
 * @param {string} [dbPath] Optional override path (e.g. ':memory:' for tests).
 */
function createDatabase(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('lost', 'found')),
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      date TEXT NOT NULL,
      contact TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_data TEXT NOT NULL DEFAULT '',
      claimed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const seededRow = db.prepare("SELECT value FROM app_meta WHERE key = 'seeded'").get();
  if (!seededRow) {
    seedInitialItems(db);
    db.prepare("INSERT INTO app_meta (key, value) VALUES ('seeded', '1')").run();
  }

  return db;
}

function seedInitialItems(db) {
  const insert = db.prepare(`
    INSERT INTO items (type, title, category, location, date, contact, description, claimed)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const today = new Date().toISOString().slice(0, 10);
  const samples = [
    [
      'lost',
      'Casio Scientific Calculator (fx-991EX)',
      'Electronics',
      'Block A - Room 304',
      today,
      'thanuj.ad@dsu.edu.in',
      'Black calculator with a small blue sticker on the back cover. Left after Data Structures lab.',
      0
    ],
    [
      'found',
      'DSU Student ID Card',
      'ID & Cards',
      'Central Library - 2nd Floor',
      today,
      'library.desk@dsu.edu.in',
      'Found near the reference section desks. Submitted to the main library circulation counter.',
      0
    ],
    [
      'lost',
      'Navy Blue Wildcraft Backpack',
      'Bags & Clothing',
      'Main Canteen Seating Area',
      today,
      '+91 98450 11223',
      'Contains a spiral notebook for Full Stack Development and a stainless steel water bottle.',
      0
    ],
    [
      'found',
      'Silver Keychain with 3 Keys',
      'Keys & Wallets',
      'Innovation Block Parking',
      today,
      'security.gate1@dsu.edu.in',
      'Has a small metallic Batman tag attached. Available for verification at Security Gate 1.',
      1
    ]
  ];

  for (const row of samples) {
    insert.run(...row);
  }
}

function mapRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    category: row.category,
    location: row.location,
    date: row.date,
    contact: row.contact,
    description: row.description,
    imageData: row.image_data || '',
    claimed: Boolean(row.claimed),
    createdAt: row.created_at
  };
}

function getStats(db) {
  const row = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN type = 'lost' AND claimed = 0 THEN 1 ELSE 0 END) AS openLost,
      SUM(CASE WHEN type = 'found' AND claimed = 0 THEN 1 ELSE 0 END) AS openFound,
      SUM(CASE WHEN type = 'lost' THEN 1 ELSE 0 END) AS totalLost,
      SUM(CASE WHEN type = 'found' THEN 1 ELSE 0 END) AS totalFound,
      SUM(CASE WHEN claimed = 1 THEN 1 ELSE 0 END) AS returned
    FROM items
  `).get();

  return {
    total: Number(row.total || 0),
    openLost: Number(row.openLost || 0),
    openFound: Number(row.openFound || 0),
    totalLost: Number(row.totalLost || 0),
    totalFound: Number(row.totalFound || 0),
    returned: Number(row.returned || 0)
  };
}

function listItems(db, { q = '', type = 'all', category = 'all', status = 'all' } = {}) {
  const clauses = [];
  const params = [];

  if (type && type !== 'all' && ALLOWED_TYPES.has(type)) {
    clauses.push('type = ?');
    params.push(type);
  }

  if (category && category !== 'all') {
    clauses.push('category = ?');
    params.push(category);
  }

  if (status === 'open') {
    clauses.push('claimed = 0');
  } else if (status === 'returned') {
    clauses.push('claimed = 1');
  }

  const trimmedQuery = String(q || '').trim().toLowerCase();
  if (trimmedQuery) {
    const likePattern = `%${trimmedQuery}%`;
    clauses.push('(LOWER(title) LIKE ? OR LOWER(location) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ?)');
    params.push(likePattern, likePattern, likePattern, likePattern);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const sql = `
    SELECT id, type, title, category, location, date, contact, description, image_data, claimed, created_at
    FROM items
    ${whereSql}
    ORDER BY claimed ASC, date DESC, id DESC
  `;

  const rows = db.prepare(sql).all(...params);
  return rows.map(mapRow);
}

function validateItemPayload(payload) {
  const errors = [];
  const type = String(payload?.type || '').trim().toLowerCase();
  const title = String(payload?.title || '').trim();
  const category = String(payload?.category || '').trim() || 'Other';
  const location = String(payload?.location || '').trim();
  const date = String(payload?.date || '').trim();
  const contact = String(payload?.contact || '').trim();
  const description = String(payload?.description || '').trim();
  const imageData = String(payload?.imageData || '').trim();

  if (!ALLOWED_TYPES.has(type)) {
    errors.push('Type must be either "lost" or "found".');
  }
  if (!title) {
    errors.push('Item name is required.');
  } else if (title.length > 120) {
    errors.push('Item name must be 120 characters or fewer.');
  }
  if (!ALLOWED_CATEGORIES.includes(category)) {
    errors.push('Please select a valid category.');
  }
  if (!location) {
    errors.push('Location is required.');
  } else if (location.length > 120) {
    errors.push('Location must be 120 characters or fewer.');
  }
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    errors.push('A valid date (YYYY-MM-DD) is required.');
  }
  if (!contact) {
    errors.push('Contact information is required.');
  } else if (contact.length > 120) {
    errors.push('Contact must be 120 characters or fewer.');
  }
  if (description.length > 600) {
    errors.push('Description must be 600 characters or fewer.');
  }
  if (imageData && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(imageData)) {
    errors.push('Uploaded image format must be PNG, JPEG, WEBP, or GIF.');
  }
  if (imageData.length > 1_500_000) {
    errors.push('Uploaded image is too large (max ~1 MB).');
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { type, title, category, location, date, contact, description, imageData }
  };
}

function createItem(db, payload) {
  const result = db.prepare(`
    INSERT INTO items (type, title, category, location, date, contact, description, image_data, claimed)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    payload.type,
    payload.title,
    payload.category,
    payload.location,
    payload.date,
    payload.contact,
    payload.description,
    payload.imageData
  );

  const row = db.prepare('SELECT * FROM items WHERE id = ?').get(result.lastInsertRowid);
  return mapRow(row);
}

function updateItemClaimed(db, id, claimed) {
  const existing = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  if (!existing) return null;

  const nextClaimed = typeof claimed === 'boolean' ? (claimed ? 1 : 0) : (existing.claimed ? 0 : 1);
  db.prepare('UPDATE items SET claimed = ? WHERE id = ?').run(nextClaimed, id);

  const updated = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  return mapRow(updated);
}

function deleteItem(db, id) {
  const info = db.prepare('DELETE FROM items WHERE id = ?').run(id);
  return info.changes > 0;
}

module.exports = {
  ALLOWED_CATEGORIES,
  createDatabase,
  getStats,
  listItems,
  validateItemPayload,
  createItem,
  updateItemClaimed,
  deleteItem
};
