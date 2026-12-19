'use strict';
const { cmd, sha, safeEq, ID_RE, httpErr, bad, getProject, saveProject, fail } = require('../lib/kv');

// Keeps only safe, bounded fields from the summary the owner's browser sends.
function sanitizeClusters(clusters, questionCount) {
  if (!Array.isArray(clusters) || clusters.length !== questionCount) throw bad('Invalid summary');
  return clusters.map(list => (Array.isArray(list) ? list : []).slice(0, 2000).map(c => ({
    text: String(c.text || '').slice(0, 2000),
    count: Math.max(0, Math.floor(Number(c.count) || 0)),
    langs: (Array.isArray(c.langs) ? c.langs : []).slice(0, 50).map(l => String(l).slice(0, 20)),
  })));
}

module.exports = async (req, res) => {
  try {
    const id = String(req.query.id || '');
    if (!ID_RE.test(id)) throw httpErr(404, 'Not found');
    const p = await getProject(id);
    if (!p) throw httpErr(404, 'Not found');

    // Every owner action needs the owner key
    const [keyId, secret] = String(req.headers['x-owner-key'] || '').split('.');
    if (keyId !== id || !secret || !safeEq(sha(secret), p.ownerHash)) {
      throw httpErr(401, 'Wrong owner key');
    }

    // Dashboard data: summary plus all raw responses not yet compacted
    if (req.method === 'GET') {
      const list = await cmd('LRANGE', 'r:' + id, 0, -1);
      return res.status(200).json({
        form: p.form,
        total: p.total,
        clusters: p.clusters,
        responses: list.map(x => JSON.parse(x)),
      });
    }

    // Compact: save the summary and remove the raw responses that were summarized
    if (req.method === 'POST') {
      const b = req.body || {};
      if (b.action !== 'compact') throw bad('Unknown action');
      const count = Number(b.count);
      if (!Number.isInteger(count) || count < 0) throw bad('Invalid count');
      const clusters = sanitizeClusters(b.clusters, p.form.questions.length);
      // LTRIM removes only the first `count` items, so responses that arrive meanwhile are kept
      await cmd('LTRIM', 'r:' + id, count, -1);
      p.total += count;
      p.clusters = clusters;
      await saveProject(id, p);
      return res.status(200).json({ ok: true });
    }

    // Delete the whole project
    if (req.method === 'DELETE') {
      await cmd('DEL', 'p:' + id, 'r:' + id, 's:' + id);
      return res.status(200).json({ ok: true });
    }

    throw httpErr(405, 'Method not allowed');
  } catch (e) {
    fail(res, e);
  }
};
