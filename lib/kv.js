'use strict';
const crypto = require('crypto');

const KV_URL = process.env.KV_REST_API_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN;
const ID_RE = /^[a-f0-9]{12}$/;

async function cmd(...args) {
  if (!KV_URL || !KV_TOKEN) throw new Error('Storage is not connected to this project');
  const r = await fetch(KV_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || 'Storage error');
  return j.result;
}

const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function safeEq(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function httpErr(status, message) {
  return Object.assign(new Error(message), { status });
}
const bad = m => httpErr(400, m);

// Returns trimmed text, or throws a 400 error if the value is invalid.
function clean(v, max, required) {
  if (typeof v !== 'string') throw bad('Invalid input');
  const s = v.trim();
  if (required && !s) throw bad('This field is required');
  if (s.length > max) throw bad('Text is too long');
  return s;
}

async function getProject(id) {
  const raw = await cmd('GET', 'p:' + id);
  return raw ? JSON.parse(raw) : null;
}
async function saveProject(id, p) {
  await cmd('SET', 'p:' + id, JSON.stringify(p));
}

function fail(res, e) {
  if (!e.status) console.error(e);
  res.status(e.status || 500).json({ error: e.status ? e.message : 'Server error' });
}

module.exports = { cmd, sha, safeEq, ID_RE, httpErr, bad, clean, getProject, saveProject, fail };
