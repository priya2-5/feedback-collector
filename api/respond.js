'use strict';
const { cmd, ID_RE, httpErr, bad, clean, getProject, fail } = require('../lib/kv');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') throw httpErr(405, 'Method not allowed');
    const id = String(req.query.id || '');
    if (!ID_RE.test(id)) throw httpErr(404, 'Not found');
    const p = await getProject(id);
    if (!p) throw httpErr(404, 'Not found');

    const b = req.body || {};
    if (typeof b.rid !== 'string' || !/^[a-z0-9]{8,40}$/.test(b.rid)) throw bad('Invalid submission');
    if (!Array.isArray(b.answers) || b.answers.length !== p.form.questions.length) {
      throw bad('Please answer every question');
    }
    const answers = b.answers.map(a => clean(a, 2000, true));
    const lang = typeof b.lang === 'string' && /^[a-zA-Z-]{2,20}$/.test(b.lang) ? b.lang : 'und';

    // SADD returns 0 if this submission ID was already received (protects against double sends)
    const fresh = await cmd('SADD', 's:' + id, b.rid);
    if (fresh === 0) return res.status(409).json({ error: 'This feedback was already received.' });

    await cmd('RPUSH', 'r:' + id, JSON.stringify({ lang, a: answers, t: Date.now() }));
    return res.status(201).json({ ok: true });
  } catch (e) {
    fail(res, e);
  }
};
