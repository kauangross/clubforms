const express = require('express');
const pages = require('../controllers/page.controller');
const submissions = require('../controllers/submission.controller');
const admin = require('../controllers/admin.controller');

const router = express.Router();

router.get('/', pages.showForm);
router.post('/responses', submissions.createSubmission);
router.get('/admin', pages.showAdmin);
router.get('/admin/responses/:id', pages.showResponseDetails);
router.get('/admin/atletas/:id', pages.showAthleteHistory);
router.post('/admin/responses/:id/delete', admin.deleteResponse);

module.exports = router;
