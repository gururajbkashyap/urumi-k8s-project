/**
 * GET /api/jobs/:id – poll status of an async create-from-prompt job.
 */

const express = require('express');
const jobs = require('../jobs');

const router = express.Router();

router.get('/:id', (req, res) => {
  jobs.prune();
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json(job);
});

module.exports = router;
