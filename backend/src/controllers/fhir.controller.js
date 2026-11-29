const responseRepository = require('../repositories/response.repository');
const { buildFhirBundle } = require('../services/fhir/export.service');
const { buildQuestionnaireResource } = require('../services/fhir/questionnaire.resource');
const { isUuid } = require('../validators/uuid.validator');

function getQuestionnaire(req, res) {
  res.type('application/fhir+json').json(buildQuestionnaireResource());
}

async function exportResponse(req, res, next) {
  if (!isUuid(req.params.id)) {
    return res.status(404).json({
      resourceType: 'OperationOutcome',
      issue: [{ severity: 'error', code: 'not-found', diagnostics: 'Identificador de resposta inválido.' }]
    });
  }
  try {
    const response = await responseRepository.findActiveResponseById(req.params.id);
    if (!response) {
      return res.status(404).json({
        resourceType: 'OperationOutcome',
        issue: [{ severity: 'error', code: 'not-found', diagnostics: 'Resposta não encontrada ou excluída.' }]
      });
    }

    const bundle = buildFhirBundle(response);
    res.setHeader('Content-Disposition', `attachment; filename="clubforms-${response.id}-fhir-r4.json"`);
    return res.type('application/fhir+json').send(JSON.stringify(bundle, null, 2));
  } catch (error) {
    next(error);
  }
}

module.exports = { getQuestionnaire, exportResponse };
