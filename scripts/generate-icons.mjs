import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const iconsDir = resolve(rootDir, 'public', 'icons');
const docsDir = resolve(rootDir, 'docs');

mkdirSync(iconsDir, { recursive: true });
mkdirSync(docsDir, { recursive: true });

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }
  throw new Error('No headless Chrome/Chromium binary found for icon rendering.');
}

// Chrome Web Store 128x128 artwork (96x96 badge with 16px transparent margin + soft drop shadow)
function createStoreSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="bgGrad" x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3B5BDB"/>
      <stop offset="55%" stop-color="#2274C8"/>
      <stop offset="100%" stop-color="#0D9488"/>
    </linearGradient>
    <linearGradient id="glossGrad" x1="16" y1="16" x2="16" y2="112" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.18"/>
      <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.0"/>
    </linearGradient>
    <filter id="cardShadow" x="4" y="6" width="120" height="122" filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="3" stdDeviation="3.5" flood-color="#0F172A" flood-opacity="0.28"/>
    </filter>
    <filter id="fgShadow" x="28" y="34" width="76" height="68" filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="1.5" stdDeviation="1.2" flood-color="#0F172A" flood-opacity="0.18"/>
    </filter>
  </defs>
  <g filter="url(#cardShadow)">
    <rect x="16" y="16" width="96" height="96" rx="22" fill="url(#bgGrad)"/>
    <rect x="16" y="16" width="96" height="96" rx="22" fill="url(#glossGrad)"/>
    <rect x="16.75" y="16.75" width="94.5" height="94.5" rx="21.25" fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="1.5"/>
  </g>
  <g filter="url(#fgShadow)" fill="none" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round">
    <path d="M 39 84 L 39 44 L 56 44 A 11.5 11.5 0 0 1 56 67 L 39 67" stroke-width="8.5"/>
    <path d="M 54 67 L 67 84" stroke-width="8.5"/>
    <path d="M 76 54 L 87 64 L 76 74" stroke-width="7.2" stroke="#CCFBF1"/>
  </g>
</svg>`;
}

// Toolbar / UI icon artwork (fuller 116x116 framing inside 128-unit viewBox for sharp 16/32/48px legibility)
function createToolbarSvg(size) {
  const strokeMain = size <= 16 ? 12.2 : 10.2;
  const strokeChevron = size <= 16 ? 10.2 : 8.6;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="bgGrad" x1="6" y1="6" x2="122" y2="122" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#3B5BDB"/>
      <stop offset="55%" stop-color="#2274C8"/>
      <stop offset="100%" stop-color="#0D9488"/>
    </linearGradient>
    <linearGradient id="glossGrad" x1="6" y1="6" x2="6" y2="122" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.18"/>
      <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.0"/>
    </linearGradient>
  </defs>
  <rect x="6" y="6" width="116" height="116" rx="27" fill="url(#bgGrad)"/>
  <rect x="6" y="6" width="116" height="116" rx="27" fill="url(#glossGrad)"/>
  <rect x="7" y="7" width="114" height="114" rx="26" fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="2"/>
  <g fill="none" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round">
    <path d="M 33 89 L 33 39 L 54 39 A 14 14 0 0 1 54 67 L 33 67" stroke-width="${strokeMain}"/>
    <path d="M 52 67 L 68 89" stroke-width="${strokeMain}"/>
    <path d="M 80 51 L 94 64 L 80 77" stroke-width="${strokeChevron}" stroke="#CCFBF1"/>
  </g>
</svg>`;
}

const jobs = [
  { name: 'store-128', size: 128, svg: createStoreSvg(), outputs: [resolve(iconsDir, 'icon-128.png'), resolve(docsDir, 'store-icon-128.png')] },
  { name: 'icon-48', size: 48, svg: createToolbarSvg(48), outputs: [resolve(iconsDir, 'icon-48.png')] },
  { name: 'icon-32', size: 32, svg: createToolbarSvg(32), outputs: [resolve(iconsDir, 'icon-32.png')] },
  { name: 'icon-16', size: 16, svg: createToolbarSvg(16), outputs: [resolve(iconsDir, 'icon-16.png')] },
];

const htmlPage = `<!doctype html>
<html>
<body>
<script>
  const jobs = ${JSON.stringify(jobs.map(({ name, size, svg }) => ({ name, size, svg })))};
  async function run() {
    for (const job of jobs) {
      const blob = new Blob([job.svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      await new Promise((resolveImg, rejectImg) => {
        const img = new Image();
        img.onload = async () => {
          const canvas = document.createElement('canvas');
          canvas.width = job.size;
          canvas.height = job.size;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, job.size, job.size);
          ctx.drawImage(img, 0, 0, job.size, job.size);
          URL.revokeObjectURL(url);
          await fetch('/save/' + job.name, { method: 'POST', body: canvas.toDataURL('image/png') });
          resolveImg();
        };
        img.onerror = rejectImg;
        img.src = url;
      });
    }
    await fetch('/done', { method: 'POST' });
    document.title = 'DONE';
  }
  run();
</script>
</body>
</html>`;

let doneResolve;
const donePromise = new Promise((res) => {
  doneResolve = res;
});

const server = createServer((req, res) => {
  if (req.method === 'POST' && req.url?.startsWith('/save/')) {
    const jobName = req.url.slice('/save/'.length);
    const job = jobs.find((j) => j.name === jobName);
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      if (job) {
        const pngBuf = Buffer.from(body.replace(/^data:image\/png;base64,/, ''), 'base64');
        for (const outPath of job.outputs) {
          writeFileSync(outPath, pngBuf);
        }
      }
      res.writeHead(200);
      res.end('ok');
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/done') {
    res.writeHead(200);
    res.end('ok');
    doneResolve();
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(htmlPage);
});

const chromeBin = findChromeBinary();
await new Promise((res) => server.listen(0, '127.0.0.1', res));
const { port } = server.address();
const userDataDir = mkdtempSync(join(tmpdir(), 'replacio-icons-'));

try {
  await Promise.all([
    execFileAsync(
      chromeBin,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-dev-shm-usage',
        '--no-proxy-server',
        `--user-data-dir=${userDataDir}`,
        '--virtual-time-budget=3000',
        '--dump-dom',
        `http://127.0.0.1:${port}/`,
      ],
      { timeout: 25000 },
    ),
    donePromise,
  ]);
} finally {
  server.close();
  rmSync(userDataDir, { recursive: true, force: true });
}

console.log('Generated refined Replacio icons (16, 32, 48, 128px) and store-icon-128.png.');
