import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const BLOCKED_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
  '/public/assets/aistudio/tmp_2f25327e-284b-4101-8039-1ef8d30769a8_e23b0628.jpeg',
  '/public/assets/aistudio/IMG_20191016_152152_faa1e225.jpg',
]);

app.use((req, res, next) => {
  if (
    BLOCKED_PATHS.has(req.path) ||
    req.path.startsWith('/node_modules') ||
    req.path.startsWith('/drafts') ||
    req.path.startsWith('/.')
  ) {
    return res.status(404).end();
  }
  if (req.path.startsWith('/public/assets/portraits/')) {
    res.setHeader('X-Robots-Tag', 'noimageindex, noarchive');
  }
  next();
});

app.use(express.static(__dirname, { dotfiles: 'ignore' }));

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
