/* ============================================================
   Minsky — a small lead server for the Marvin brief.

   Accepts POST /api/lead from the site, appends to leads.jsonl and,
   when SLACK_WEBHOOK_URL is set, posts to Slack. /leads shows them,
   newest and hottest first. Also serves ../crt-screen so the service
   works on its own. No dependencies.

   Run:  PORT=12000 node lead-server/lead-server.mjs
   Env:  PORT, SLACK_WEBHOOK_URL, LEADS_KEY (protects /leads),
         CORS_ORIGIN (default *)
   ============================================================ */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', 'crt-screen');
const LEADS = path.join(HERE, 'leads.jsonl');
const PORT = Number(process.env.PORT || 12000);
const KEY = process.env.LEADS_KEY || '';
const SLACK = process.env.SLACK_WEBHOOK_URL || '';
const ORIGINS = (process.env.CORS_ORIGIN || '*').split(',')
  .map(function (o) { return o.trim(); })
  .filter(Boolean);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.woff2': 'font/woff2'
};

const CORS = {
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin'
};

/* a comma-separated list in CORS_ORIGIN lets a preview and production share
   the one endpoint; anything unlisted gets no allow-origin and is refused */
function corsFor(req) {
  const from = req.headers.origin || '';
  const hit = ORIGINS.indexOf('*') !== -1 ? '*' :
    (ORIGINS.indexOf(from) !== -1 ? from : '');
  return hit ? { 'Access-Control-Allow-Origin': hit } : {};
}

function send(res, code, body, type, req) {
  res.writeHead(code, Object.assign({
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store'
  }, CORS, req ? corsFor(req) : {}));
  res.end(body);
}

/* a lead form is cheap to hammer; keep it to 8 an hour per address */
const hits = new Map();
function throttled(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(function (t) { return now - t < 3600e3; });
  list.push(now);
  hits.set(ip, list);
  return list.length > 8;
}

function readLeads() {
  try {
    return fs.readFileSync(LEADS, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(function (line) {
        try { return JSON.parse(line); } catch (e) { return null; }
      })
      .filter(Boolean);
  } catch (e) {
    return [];
  }
}

function score(lead) {
  let n = 0;
  if (lead.timeline === 'This month') n += 3;
  else if (lead.timeline === 'This quarter') n += 2;
  else n += 1;
  if (lead.next === '20-minute call') n += 2;
  if (lead.company) n += 1;
  if ((lead.message || '').length > 80) n += 1;
  return n;
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function dashboard(leads) {
  const rows = leads
    .slice()
    .sort(function (a, b) { return score(b) - score(a) || String(b.ts).localeCompare(String(a.ts)); })
    .map(function (l) {
      const s = score(l);
      return '<article class="lead">' +
        '<header><h2>' + esc(l.name) + (l.company ? ' <span>· ' + esc(l.company) + '</span>' : '') + '</h2>' +
        '<p class="score s' + s + '">' + s + '</p></header>' +
        '<p class="meta">' + esc(l.email) + ' · ' + esc(l.timeline) + ' · ' + esc(l.next) + ' · ' + esc(l.ts) + '</p>' +
        '<p class="msg">' + esc(l.message) + '</p>' +
        '<details><summary>Brief</summary><pre>' + esc(l.brief) + '</pre></details>' +
        '</article>';
    })
    .join('');

  return '<!doctype html><meta charset="utf-8"><title>Marvin leads</title>' +
    '<style>' +
    ':root{color-scheme:dark}body{margin:0;padding:28px;background:#0b0a09;color:#efe8dc;' +
    'font:14px/1.5 ui-sans-serif,system-ui,sans-serif}' +
    'h1{font:500 15px/1 ui-monospace,monospace;letter-spacing:.24em;text-transform:uppercase;color:#8f877b;' +
    'margin:0 0 22px;padding-bottom:12px;border-bottom:1px solid #2a2622}' +
    '.lead{border:1px solid #2a2622;border-radius:4px;padding:14px 16px;margin:0 0 12px;background:#121010}' +
    '.lead header{display:flex;justify-content:space-between;gap:12px;align-items:baseline}' +
    '.lead h2{margin:0;font-size:15px;font-weight:500}.lead h2 span{color:#8f877b;font-weight:400}' +
    '.score{margin:0;font:600 13px/1 ui-monospace,monospace;padding:4px 8px;border-radius:2px;' +
    'background:#2a2622;color:#efe8dc}.s6,.s7{background:#7a3d00;color:#ffd7a4}.s5{background:#3d3a00;color:#f3ec9b}' +
    '.meta{margin:6px 0 0;font:11px/1.4 ui-monospace,monospace;color:#8f877b}' +
    '.msg{margin:8px 0 0;color:#a9a196}details{margin-top:8px}summary{cursor:pointer;color:#8f877b;font-size:12px}' +
    'pre{white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace;color:#a9a196;background:#080706;' +
    'padding:10px;border-radius:3px;overflow:auto}' +
    '.empty{color:#6b655c}' +
    '</style>' +
    '<h1>Marvin leads · ' + leads.length + '</h1>' +
    (rows || '<p class="empty">No leads yet.</p>');
}

async function slack(text) {
  if (!SLACK) return;
  try {
    await fetch(SLACK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text })
    });
  } catch (e) {
    console.warn('[lead] slack failed:', e.message);
  }
}

const server = http.createServer(function (req, res) {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));

  if (req.method === 'OPTIONS') return send(res, 204, '', null, req);

  if (req.method === 'GET' && url.pathname === '/healthz') {
    return send(res, 200, 'ok');
  }

  if (req.method === 'POST' && url.pathname === '/api/lead') {
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress || 'unknown';
    if (throttled(ip)) {
      return send(res, 429, '{"ok":false,"error":"too many"}', TYPES['.json'], req);
    }
    let raw = '';
    req.on('data', function (c) {
      raw += c;
      if (raw.length > 200000) req.destroy();
    });
    req.on('end', function () {
      let lead;
      try { lead = JSON.parse(raw); } catch (e) { return send(res, 400, '{"ok":false,"error":"bad json"}', TYPES['.json'], req); }
      const name = String(lead.name || '').trim();
      const email = String(lead.email || '').trim();
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return send(res, 422, '{"ok":false,"error":"name and email required"}', TYPES['.json'], req);
      }
      const record = {
        id: 'lead_' + Date.now().toString(36),
        name: name.slice(0, 120),
        email: email.slice(0, 200),
        company: String(lead.company || '').slice(0, 160),
        message: String(lead.message || '').slice(0, 4000),
        timeline: String(lead.timeline || ''),
        next: String(lead.next || ''),
        brief: String(lead.brief || '').slice(0, 20000),
        page: lead.page || null,
        ts: new Date().toISOString()
      };
      try {
        fs.appendFileSync(LEADS, JSON.stringify(record) + '\n');
      } catch (e) {
        /* a read-only or full disk must not lose the lead or the process */
        console.error('lead not stored: ' + e.message);
      }
      slack(':inbox_tray: *New brief* — ' + record.name +
        (record.company ? ' (' + record.company + ')' : '') +
        '\n' + record.email + ' · ' + record.timeline + ' · ' + record.next +
        '\n' + record.message);
      send(res, 200, JSON.stringify({ ok: true, id: record.id }), TYPES['.json'], req);
    });
    return;
  }

  if (req.method === 'GET' && (url.pathname === '/leads' || url.pathname === '/api/leads')) {
    if (KEY && url.searchParams.get('key') !== KEY) return send(res, 404, 'Not found');
    const leads = readLeads();
    if (url.pathname === '/api/leads') return send(res, 200, JSON.stringify(leads), TYPES['.json']);
    return send(res, 200, dashboard(leads), TYPES['.html']);
  }

  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep) && file !== ROOT) return send(res, 403, 'Forbidden');
  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    res.writeHead(200, Object.assign({
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    }, CORS, corsFor(req)));
    fs.createReadStream(file).pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', function () {
  console.log('minsky on http://0.0.0.0:' + PORT + '  (leads: /leads' + (KEY ? '?key=…' : '') + ')');
});
