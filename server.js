const path = require('path');
const express = require('express');
const {
  ALLOWED_CATEGORIES,
  createDatabase,
  getStats,
  listItems,
  validateItemPayload,
  createItem,
  updateItemClaimed,
  deleteItem
} = require('./src/db');

/**
 * Builds and configures the Express application with API routes and static frontend hosting.
 * @param {object} [options]
 * @param {string} [options.dbPath]
 */
function createApp(options = {}) {
  const app = express();
  const db = createDatabase(options.dbPath);
  app.locals.db = db;

  app.use(express.json({ limit: '2mb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'campus-lost-and-found', timestamp: new Date().toISOString() });
  });

  app.get('/api/meta', (_req, res) => {
    res.json({
      categories: ALLOWED_CATEGORIES,
      stats: getStats(db)
    });
  });

  app.get('/api/items', (req, res) => {
    const { q = '', type = 'all', category = 'all', status = 'all' } = req.query;
    const items = listItems(db, { q, type, category, status });
    const stats = getStats(db);
    res.json({ items, stats });
  });

  app.post('/api/items', (req, res) => {
    const validation = validateItemPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.errors[0],
        errors: validation.errors
      });
    }

    const item = createItem(db, validation.data);
    const stats = getStats(db);
    return res.status(201).json({ item, stats });
  });

  app.patch('/api/items/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid item ID.' });
    }

    const claimed = typeof req.body?.claimed === 'boolean' ? req.body.claimed : undefined;
    const item = updateItemClaimed(db, id, claimed);
    if (!item) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    const stats = getStats(db);
    return res.json({ item, stats });
  });

  app.delete('/api/items/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid item ID.' });
    }

    const deleted = deleteItem(db, id);
    if (!deleted) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    const stats = getStats(db);
    return res.json({ deletedId: id, stats });
  });

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Campus Lost & Found server running at http://localhost:${PORT}`);
  });
}

module.exports = { createApp };
