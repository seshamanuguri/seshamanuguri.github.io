import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  PRIVATE_DIR,
  CV_PDF_PATH,
  loadCvData,
  renderCvPdf,
  saveCvDataAndRegeneratePdf
} from './private/cv-pdf.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const OWNER_EMAIL = 'manugurisesha@gmail.com';

app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

const FIREBASE_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');

function getFirebaseApiKey() {
  try {
    const cfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8'));
    return typeof cfg.apiKey === 'string' ? cfg.apiKey : '';
  } catch {
    return '';
  }
}

async function verifyOwnerRequest(req) {
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, status: 401, error: 'Invalid authentication token.' };
  }

  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    return { ok: false, status: 500, error: 'Authentication configuration missing.' };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      }
    );
    if (!resp.ok) {
      return { ok: false, status: 401, error: 'Invalid or expired session.' };
    }
    const payload = await resp.json();
    const user = Array.isArray(payload?.users) ? payload.users[0] : null;
    if (!user || user.email !== OWNER_EMAIL || user.emailVerified !== true) {
      return { ok: false, status: 403, error: 'Owner permissions required.' };
    }
    return { ok: true, user };
  } catch {
    return { ok: false, status: 502, error: 'Could not verify session.' };
  }
}

const BLOCKED_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
  '/firebase-blueprint.json',
  '/firestore.rules',
  '/firestore.rules.test.ts',
  '/security_spec.md',
  '/eslint.config.js',
  '/public/assets/aistudio/tmp_2f25327e-284b-4101-8039-1ef8d30769a8_e23b0628.jpeg',
  '/public/assets/aistudio/IMG_20191016_152152_faa1e225.jpg',
]);

// Lightweight per-IP sliding-window rate limiter for CV downloads (max 10 / 15 min)
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQUESTS = 10;
const downloadRateMap = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const timestamps = (downloadRateMap.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    downloadRateMap.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  downloadRateMap.set(ip, timestamps);
  if (downloadRateMap.size > 2000) {
    for (const [key, list] of downloadRateMap.entries()) {
      if (!list.some((ts) => now - ts < RATE_WINDOW_MS)) {
        downloadRateMap.delete(key);
      }
    }
  }
  return false;
}

const EMAIL_PATTERN = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
const REQUEST_ID_PATTERN = /^[a-zA-Z0-9_\-]{1,128}$/;

app.use((req, res, next) => {
  if (
    BLOCKED_PATHS.has(req.path) ||
    req.path.startsWith('/node_modules') ||
    req.path.startsWith('/drafts') ||
    req.path.startsWith('/private') ||
    req.path.startsWith('/.')
  ) {
    return res.status(404).end();
  }
  if (req.path.startsWith('/public/assets/portraits/')) {
    res.setHeader('X-Robots-Tag', 'noimageindex, noarchive');
  }
  next();
});

// Owner-only: retrieve structured CV JSON for editing
app.get('/api/cv/owner-data', async (req, res) => {
  const authResult = await verifyOwnerRequest(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({ error: authResult.error });
  }
  try {
    const data = loadCvData();
    res.setHeader('Cache-Control', 'no-store, private');
    return res.json(data);
  } catch {
    return res.status(500).json({ error: 'Unable to load CV data.' });
  }
});

// Owner-only: save structured CV JSON and regenerate private PDF
app.post('/api/cv/update', async (req, res) => {
  const authResult = await verifyOwnerRequest(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({ error: authResult.error });
  }
  try {
    const updated = await saveCvDataAndRegeneratePdf(req.body);
    res.setHeader('Cache-Control', 'no-store, private');
    return res.json({ ok: true, cv: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to save CV.';
    return res.status(400).json({ error: message });
  }
});

// Visitor & owner: download private CV PDF after submitting email
app.post('/api/cv/download', async (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (isRateLimited(clientIp)) {
    return res.status(429).json({ error: 'Too many download requests. Please try again later.' });
  }

  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const rawRequestId = typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';

  if (
    rawEmail.length < 5 ||
    rawEmail.length > 254 ||
    !EMAIL_PATTERN.test(rawEmail)
  ) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }

  if (!REQUEST_ID_PATTERN.test(rawRequestId)) {
    return res.status(400).json({ error: 'Invalid request reference.' });
  }

  if (!CV_PDF_PATH.startsWith(PRIVATE_DIR + path.sep)) {
    return res.status(404).json({ error: 'CV file is currently unavailable.' });
  }

  if (!fs.existsSync(CV_PDF_PATH)) {
    try {
      await renderCvPdf(loadCvData(), CV_PDF_PATH);
    } catch {
      return res.status(500).json({ error: 'CV file is currently unavailable.' });
    }
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="Sesha_Manuguri_CV.pdf"');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Robots-Tag', 'noindex, noarchive, nofollow');

  const stream = fs.createReadStream(CV_PDF_PATH);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to read CV file.' });
    }
  });
  stream.pipe(res);
});

app.use(express.static(__dirname, { dotfiles: 'ignore' }));

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
