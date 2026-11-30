const { QUESTIONS, QUESTIONNAIRE_VERSION, QUESTIONNAIRE_URL, FHIR_BASE_URL } = require('../../config/questionnaire');
const { NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../../config/pain-regions');
const { buildQuestionnaireResource } = require('./questionnaire.resource');
const {
  MEASURE_SYSTEM,
  BODY_REGION_SYSTEM,
  PAIN_SEVERITY_CODING,
  measureConcept,
  buildBodyRegionCodeSystem,
  buildMeasureCodeSystem
} = require('./codesystems');
const { derivedResourceId } = require('./ids');

const UCUM_SYSTEM = 'http://unitsofmeasure.org';
const SCORE_UNIT = '{score}';
const ATHLETE_IDENTIFIER_SYSTEM = `${FHIR_BASE_URL}/identifiers/athlete`;
const RESPONSE_IDENTIFIER_SYSTEM = `${FHIR_BASE_URL}/identifiers/questionnaire-response`;

function asDateTime(value) {
  return new Date(value).toISOString();
}

// Todas as Observations usam valueQuantity com unidade UCUM:
// "h" para horas de sono e "{score}" para as escalas, inclusive o grau de dor.
function quantity(value, ucumCode) {
  return { value: Number(value), system: UCUM_SYSTEM, code: ucumCode, unit: ucumCode };
}

function surveyCategory() {
  return [{
    coding: [{
      system: 'http://terminology.hl7.org/CodeSystem/observation-category',
      code: 'survey',
      display: 'Survey'
    }]
  }];
}

function buildPatient(athlete) {
  return {
    resourceType: 'Patient',
    id: athlete.id,
    identifier: [{
      system: ATHLETE_IDENTIFIER_SYSTEM,
      value: athlete.id
    }],
    active: true
  };
}

function buildQuestionnaireResponse(response, patientFullUrl) {
  const items = QUESTIONS.map((question) => {
    const value = response.answers[question.code];
    const answer = question.type === 'decimal'
      ? { valueDecimal: Number(value) }
      : { valueInteger: Number(value) };
    return {
      linkId: question.linkId,
      text: question.text,
      answer: [answer]
    };
  });

  const painEntries = response.pains.map((pain) => {
    const entryItems = [{
      linkId: 'body-region',
      text: 'Região corporal',
      answer: [{
        valueCoding: {
          system: BODY_REGION_SYSTEM,
          code: pain.regiao_codigo,
          display: pain.region_name
        }
      }]
    }];

    if (pain.regiao_codigo !== NO_PAIN_CODE) {
      entryItems.push({
        linkId: 'pain-intensity',
        text: 'Grau da dor muscular causada pelo exercício',
        answer: [{ valueInteger: Number(pain.intensidade) }]
      });
    }
    if (pain.regiao_codigo === OTHER_PAIN_CODE && pain.descricao_outro) {
      entryItems.push({
        linkId: 'other-region-description',
        text: 'Descreva a outra região',
        answer: [{ valueString: pain.descricao_outro }]
      });
    }
    return { linkId: 'pain-entry', item: entryItems };
  });

  items.push(...painEntries);

  return {
    resourceType: 'QuestionnaireResponse',
    id: response.id,
    identifier: {
      system: RESPONSE_IDENTIFIER_SYSTEM,
      value: response.id
    },
    questionnaire: `${QUESTIONNAIRE_URL}|${QUESTIONNAIRE_VERSION}`,
    status: 'completed',
    subject: { reference: patientFullUrl },
    authored: asDateTime(response.submitted_at),
    // Autorrelato: o próprio atleta preenche (author) e é a fonte das respostas (source).
    author: { reference: patientFullUrl },
    source: { reference: patientFullUrl },
    item: items
  };
}

function buildMeasureObservation({ response, patientFullUrl, question }) {
  // Mesmo system/código do item do Questionnaire (extração SDC). O código também
  // compõe o id, que continua igual ao das exportações anteriores.
  const { code, display, unit } = measureConcept(question);
  return {
    resourceType: 'Observation',
    id: derivedResourceId(response.id, 'Observation', 'measure', code),
    status: 'final',
    category: surveyCategory(),
    code: {
      coding: [{ system: MEASURE_SYSTEM, code, display }],
      text: display
    },
    subject: { reference: patientFullUrl },
    effectiveDateTime: asDateTime(response.submitted_at),
    performer: [{ reference: patientFullUrl }],
    valueQuantity: quantity(response.answers[question.code], unit),
    derivedFrom: [{ reference: `urn:uuid:${response.id}` }]
  };
}

function buildPainObservation({ response, patientFullUrl, pain }) {
  const noPain = pain.regiao_codigo === NO_PAIN_CODE;
  const observation = {
    resourceType: 'Observation',
    // Única por resposta: o banco garante uma linha por (resposta, região).
    id: derivedResourceId(response.id, 'Observation', 'pain', pain.regiao_codigo),
    status: 'final',
    category: surveyCategory(),
    code: { coding: [{ ...PAIN_SEVERITY_CODING }] },
    subject: { reference: patientFullUrl },
    effectiveDateTime: asDateTime(response.submitted_at),
    performer: [{ reference: patientFullUrl }],
    // "0 – Sem dor" vira grau 0 (no LOINC 72514-3, 0 = sem dor), sem bodySite:
    // NONE não é uma região do corpo.
    valueQuantity: quantity(noPain ? 0 : pain.intensidade, SCORE_UNIT)
  };
  if (pain.regiao_codigo === OTHER_PAIN_CODE && pain.descricao_outro) {
    observation.note = [{ text: `Região informada pelo atleta: ${pain.descricao_outro}` }];
  }
  if (!noPain) {
    observation.bodySite = {
      coding: [{ system: BODY_REGION_SYSTEM, code: pain.regiao_codigo, display: pain.region_name }],
      text: pain.region_name
    };
  }
  observation.derivedFrom = [{ reference: `urn:uuid:${response.id}` }];
  return observation;
}

function buildFhirBundle(response) {
  const patient = buildPatient({ id: response.atleta_id });
  const patientFullUrl = `urn:uuid:${response.atleta_id}`;
  const questionnaire = buildQuestionnaireResource();
  const questionnaireResponse = buildQuestionnaireResponse(response, patientFullUrl);
  const bodyRegionCodeSystem = buildBodyRegionCodeSystem();
  const measureCodeSystem = buildMeasureCodeSystem();
  const resources = [
    { fullUrl: patientFullUrl, resource: patient },
    { fullUrl: bodyRegionCodeSystem.url, resource: bodyRegionCodeSystem },
    { fullUrl: measureCodeSystem.url, resource: measureCodeSystem },
    { fullUrl: QUESTIONNAIRE_URL, resource: questionnaire },
    { fullUrl: `urn:uuid:${response.id}`, resource: questionnaireResponse }
  ];

  for (const question of QUESTIONS) {
    const observation = buildMeasureObservation({ response, patientFullUrl, question });
    resources.push({ fullUrl: `urn:uuid:${observation.id}`, resource: observation });
  }

  for (const pain of response.pains) {
    const observation = buildPainObservation({ response, patientFullUrl, pain });
    resources.push({ fullUrl: `urn:uuid:${observation.id}`, resource: observation });
  }

  return {
    resourceType: 'Bundle',
    // Id estável por resposta; o timestamp continua sendo o momento da exportação.
    id: derivedResourceId(response.id, 'Bundle'),
    type: 'collection',
    timestamp: asDateTime(new Date()),
    entry: resources
  };
}

module.exports = { buildFhirBundle };
