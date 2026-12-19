'use strict';
const crypto = require('crypto');
const { sha, ID_RE, httpErr, bad, clean, getProject, saveProject, fail } = require('../lib/kv');

module.exports = async (req, res) => {
  try {
    // Owner creates a project
    if (req.method === 'POST') {
      const b = req.body || {};
      const title = clean(b.title, 200, true);
      const purpose = clean(b.purpose ?? '', 2000, false);
      if (!Array.isArray(b.questions)) throw bad('Questions must be a list');
      const questions = b.questions.map(q => clean(q ?? '', 300, false)).filter(Boolean);
      if (questions.length < 1 || questions.length > 20) throw bad('Use 1 to 20 questions');

      const id = crypto.randomBytes(6).toString('hex');
      const secret = crypto.randomBytes(24).toString('hex');
      await saveProject(id, {
        form: { id, title, purpose, questions },
        ownerHash: sha(secret),
        createdAt: Date.now(),
        total: 0,
        clusters: questions.map(() => []),
      });
      return res.status(201).json({ id, ownerKey: `${id}.${secret}` });
    }

    // Respondent loads the public form only
    if (req.method === 'GET') {
      const id = String(req.query.id || '');
      if (!ID_RE.test(id)) throw httpErr(404, 'Not found');
      const p = await getProject(id);
      if (!p) throw httpErr(404, 'Not found');
      return res.status(200).json(p.form);
    }

    throw httpErr(405, 'Method not allowed');
  } catch (e) {
    fail(res, e);
  }
};
