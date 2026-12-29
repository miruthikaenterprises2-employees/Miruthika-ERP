const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');

const { PORT, HOST, CLIENT_DIST, ensureDirectories } = require('./config');
const { initializeDatabase } = require('./db/migrate');
const { getDb, closeDb } = require('./db/connection');
const { apiNotFound, errorHandler } = require('./middleware/errorHandler');

const dashboardRoutes = require('./routes/dashboard.routes');
const categoryRoutes = require('./routes/category.routes');
const serviceRoutes = require('./routes/service.routes');
const advertisementRoutes = require('./routes/advertisement.routes');
const enquiryRoutes = require('./routes/enquiry.routes');
const customerRoutes = require('./routes/customer.routes');
const quotationRoutes = require('./routes/quotation.routes');
const jobRoutes = require('./routes/job.routes');
const settingsRoutes = require('./routes/settings.routes');
const { backupRouter, createStartupBackupIfNeeded } = require('./routes/backup.routes');

ensureDirectories();

const app = express();
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

app.get(
  '/api/health',
  require('./utils/helpers').wrap(async (_req, res) => {
    await getDb().prepare('SELECT 1 AS ok').get();
    res.json({
      status: 'ok',
      app: 'Miruthika Enterprises ERP',
      database: 'Supabase PostgreSQL',
      offline: false,
      schema: process.env.PGSCHEMA || 'public',
      timestamp: new Date().toISOString(),
    });
  })
);

app.use('/api/dashboard', dashboardRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/advertisements', advertisementRoutes);
app.use('/api/enquiries', enquiryRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/backup', backupRouter);

app.use('/api', apiNotFound);

// Serve built frontend (single-port production mode)
const indexHtmlPath = path.join(CLIENT_DIST, 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  app.use(
    express.static(CLIENT_DIST, {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexHtmlPath);
  });
} else {
  app.get('*', (_req, res) => {
    res
      .status(503)
      .send(
        '<html><body style="font-family:Segoe UI,sans-serif;padding:40px;color:#0F172A"><h2>Miruthika Enterprises ERP</h2><p>Frontend build not found. Please run <b>setup.bat</b> (or <code>npm run build</code> in the project folder) and restart <b>start-erp.bat</b>.</p></body></html>'
      );
  });
}

app.use(errorHandler);

let server = null;

async function bootstrap() {
  await initializeDatabase();
  await createStartupBackupIfNeeded();

  server = app.listen(PORT, HOST, () => {
    console.log('============================================================');
    console.log('  Miruthika Enterprises ERP is running');
    console.log(`  Local URL:  http://localhost:${PORT}`);
    console.log(`  Database:   Supabase PostgreSQL (schema: ${process.env.PGSCHEMA || 'public'})`);
    console.log('  Press Ctrl+C to stop.');
    console.log('============================================================');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n[ERROR] Port ${PORT} is already in use.`);
      console.error(`The ERP may already be running. Open http://localhost:${PORT} in your browser.`);
    } else {
      console.error('[ERROR] Failed to start server:', err.message);
    }
    process.exit(1);
  });
}

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  const done = async () => {
    try {
      await closeDb();
    } catch (_) {
      // ignore
    }
    process.exit(0);
  };
  if (server) {
    server.close(done);
    setTimeout(done, 3000).unref();
  } else {
    done();
  }
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

bootstrap().catch((err) => {
  console.error('\n[STARTUP ERROR] Could not initialize Supabase database:');
  console.error(' ', err.code ? `${err.code}: ${err.message}` : err.message);
  try {
    const { getPgConfig } = require('./config');
    const cfg = getPgConfig();
    const pwdLen = cfg.password ? cfg.password.length : (cfg.connectionString ? -1 : 0);
    console.error(
      `  [DEBUG NON-SECRET] host=${cfg.host || '(connectionString)'} port=${cfg.port || 'n/a'} user=${cfg.user || '(from url)'} database=${cfg.database || '(from url)'} passwordLength=${pwdLen} schema=${cfg.schema}`
    );
  } catch (e) {
    console.error('  [DEBUG] Config error:', e.message);
  }
  console.error('  Please check your Supabase Environment Variables (PGHOST, PGPASSWORD, etc.).\n');
  process.exit(1);
});

module.exports = app;
