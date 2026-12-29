const express = require('express');
const { getDb, transaction, localTimestamp } = require('../db/connection');
const { wrap, str, badRequest, notFound, conflict } = require('../utils/helpers');

const router = express.Router();

async function getCategoryOrThrow(db, id) {
  const row = (await db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(id)));
  if (!row) notFound('Category not found.');
  return row;
}

router.get(
  '/',
  wrap(async (_req, res) => {
    const rows = (await getDb()
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM services s WHERE s.category_id = c.id) AS service_count
         FROM categories c ORDER BY c.id ASC`
      )
      .all());
    res.json(rows);
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const row = (await getCategoryOrThrow(db, req.params.id));
    const service_count = (await db.prepare('SELECT COUNT(*) AS c FROM services WHERE category_id = ?').get(row.id)).c;
    res.json({ ...row, service_count });
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const name = str(req.body.name);
    const description = str(req.body.description);
    if (!name) badRequest('Category name is required.');
    if (name.length > 100) badRequest('Category name must be 100 characters or fewer.');

    const existing = (await db.prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?)').get(name));
    if (existing) conflict('A category with this name already exists.');

    const result = (await db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)').run(name, description));
    res.status(201).json((await db.prepare('SELECT *, 0 AS service_count FROM categories WHERE id = ?').get(Number(result.lastInsertRowid))));
  })
);

router.put(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const category = (await getCategoryOrThrow(db, req.params.id));
    const name = str(req.body.name, category.name);
    const description = req.body.description !== undefined ? str(req.body.description) : category.description;

    if (!name) badRequest('Category name is required.');
    if (name.length > 100) badRequest('Category name must be 100 characters or fewer.');

    const dup = (await db
      .prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?) AND id != ?')
      .get(name, category.id));
    if (dup) conflict('Another category with this name already exists.');

    (await db
      .prepare('UPDATE categories SET name = ?, description = ?, updated_at = ? WHERE id = ?')
      .run(name, description, localTimestamp(), category.id));
    const updated = (await db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM services s WHERE s.category_id = c.id) AS service_count
         FROM categories c WHERE c.id = ?`
      )
      .get(category.id));
    res.json(updated);
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    (await transaction(async () => {
      const category = (await getCategoryOrThrow(db, req.params.id));
      const count = (await db.prepare('SELECT COUNT(*) AS c FROM services WHERE category_id = ?').get(category.id)).c;
      if (count > 0) {
        conflict(
          `Cannot delete "${category.name}" because it has ${count} service(s). Please move or delete those services first.`
        );
      }
      (await db.prepare('DELETE FROM categories WHERE id = ?').run(category.id));
    }));
    res.json({ success: true });
  })
);

module.exports = router;
