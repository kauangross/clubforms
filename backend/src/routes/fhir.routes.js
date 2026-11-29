const express = require('express');
const fhir = require('../controllers/fhir.controller');

const router = express.Router();
router.get('/questionnaire', fhir.getQuestionnaire);
router.get('/export/:id', fhir.exportResponse);

module.exports = router;
