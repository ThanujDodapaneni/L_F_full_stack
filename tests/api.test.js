const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../server');

async function request(baseUrl, path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const body = await res.json();
  return { status: res.status, body };
}

async function runTests() {
  const app = createApp({ dbPath: ':memory:' });
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Health check & initial seeded items
    const health = await request(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);

    const initial = await request(baseUrl, '/api/items');
    assert.equal(initial.status, 200);
    assert.ok(initial.body.items.length >= 4, 'Should seed initial campus sample items');

    // 2. Submit with missing required field -> 400 error; nothing saved
    const invalid = await request(baseUrl, '/api/items', {
      method: 'POST',
      body: JSON.stringify({
        type: 'lost',
        title: 'AirPods Case',
        category: 'Electronics',
        location: '',
        date: '2026-11-26',
        contact: ''
      })
    });
    assert.equal(invalid.status, 400);
    assert.ok(invalid.body.error);

    const afterInvalid = await request(baseUrl, '/api/items');
    assert.equal(afterInvalid.body.items.length, initial.body.items.length);

    // 3. Post an item with all fields -> 201 created, counter increases
    const created = await request(baseUrl, '/api/items', {
      method: 'POST',
      body: JSON.stringify({
        type: 'lost',
        title: 'Blue HydroFlask Bottle',
        category: 'Accessories',
        location: 'Sports Complex',
        date: '2026-11-26',
        contact: 'student@dsu.edu.in',
        description: 'Matte blue 1L bottle with <script>alert(1)</script> test text'
      })
    });
    assert.equal(created.status, 201);
    const createdId = created.body.item.id;
    assert.equal(created.body.stats.openLost, initial.body.stats.openLost + 1);

    // 4. Search by keyword & filter by type and category
    const searchRes = await request(baseUrl, '/api/items?q=HydroFlask&type=lost&category=Accessories');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.items.length, 1);
    assert.equal(searchRes.body.items[0].id, createdId);

    // 5. Mark as returned / reopen -> returned count updates
    const markedReturned = await request(baseUrl, `/api/items/${createdId}`, {
      method: 'PATCH',
      body: JSON.stringify({ claimed: true })
    });
    assert.equal(markedReturned.status, 200);
    assert.equal(markedReturned.body.item.claimed, true);
    assert.equal(markedReturned.body.stats.returned, initial.body.stats.returned + 1);

    const reopened = await request(baseUrl, `/api/items/${createdId}`, {
      method: 'PATCH',
      body: JSON.stringify({ claimed: false })
    });
    assert.equal(reopened.status, 200);
    assert.equal(reopened.body.item.claimed, false);
    assert.equal(reopened.body.stats.returned, initial.body.stats.returned);

    // 6. Delete item -> item gone, other data persists
    const deleted = await request(baseUrl, `/api/items/${createdId}`, { method: 'DELETE' });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.deletedId, createdId);

    const afterDelete = await request(baseUrl, '/api/items?q=HydroFlask');
    assert.equal(afterDelete.body.items.length, 0);

    console.log('All Campus Lost & Found API tests passed!');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
