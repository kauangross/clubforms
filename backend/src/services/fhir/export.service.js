const { QUESTIONS, QUESTIONNAIRE_VERSION, QUESTIONNAIRE_URL, FHIR_BASE_URL } = require('../../config/questionnaire');
const { NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../../config/pain-regions');
const { buildQuestionnaireResource } = require('./questionnaire.resource');
const {
  MEASURE_SYSTEM,
  BODY_REGION_SYSTEM,
  buildBodyRegionCodeSystem,
  buildMeasureCodeSystem,
  buildQuestionCodeSystem
} = require('./codesystems');
const { derivedResourceId } = require('./ids');

const SCORE_UNIT = { system: 'http://unitsofmeasure.org', code: '{score}', unit: '{score}' };
const ATHLETE_IDENTIFIER_SYSTEM = `${FHIR_BASE_URL}/identifiers/athlete`;
const RESPONSE_IDENTIFIER_SYSTEM = `${FHIR_BASE_URL}/identifiers/questionnaire-response`;

function asDateTime(value) {
  return new Date(value).toISOString();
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
    item: items
  };
}

function buildMeasureObservation({ response, patientFullUrl, code, display, value, unit }) {
  const observation = {
    resourceType: 'Observation',
    id: derivedResourceId(response.id, 'Observation', 'measure', code),
    status: 'final',
    category: [{
      coding: [{
        system: 'http://terminology.hl7.org/CodeSystem/observation-category',
        code: 'survey',
        display: 'Survey'
      }]
    }],
    code: {
      coding: [{ system: MEASURE_SYSTEM, code, display }],
      text: display
    },
    subject: { reference: patientFullUrl },
    effectiveDateTime: asDateTime(response.submitted_at),
    derivedFrom: [{ reference: `urn:uuid:${response.id}` }]
  };

  if (unit) {
    observation.valueQuantity = { value: Number(value), ...unit };
  } else {
    observation.valueInteger = Number(value);
  }
  return observation;
}

function buildPainObservation({ response, patientFullUrl, pain }) {
  if (pain.regiao_codigo === NO_PAIN_CODE) return null;
  const observation = {
    resourceType: 'Observation',
    // Única por resposta: o banco garante uma linha por (resposta, região).
    id: derivedResourceId(response.id, 'Observation', 'pain', pain.regiao_codigo),
    status: 'final',
    category: [{
      coding: [{
        system: 'http://terminology.hl7.org/CodeSystem/observation-category',
        code: 'survey',
        display: 'Survey'
      }]
    }],
    code: {
      coding: [{
        system: 'http://loinc.org',
        code: '72514-3',
        display: 'Pain severity - 0-10 verbal numeric rating [Score] - Reported'
      }]
    },
    subject: { reference: patientFullUrl },
    effectiveDateTime: asDateTime(response.submitted_at),
    valueQuantity: { value: Number(pain.intensidade), ...SCORE_UNIT },
    bodySite: {
      coding: [{ system: BODY_REGION_SYSTEM, code: pain.regiao_codigo, display: pain.region_name }],
      text: pain.region_name
    },
    derivedFrom: [{ reference: `urn:uuid:${response.id}` }]
  };
  if (pain.regiao_codigo === OTHER_PAIN_CODE && pain.descricao_outro) {
    observation.note = [{ text: `Região informada pelo atleta: ${pain.descricao_outro}` }];
  }
  return observation;
}

function buildFhirBundle(response) {
  const patient = buildPatient({ id: response.atleta_id });
  const patientFullUrl = `urn:uuid:${response.atleta_id}`;
  const questionnaire = buildQuestionnaireResource();
  const questionnaireResponse = buildQuestionnaireResponse(response, patientFullUrl);
  const bodyRegionCodeSystem = buildBodyRegionCodeSystem();
  const measureCodeSystem = buildMeasureCodeSystem();
  const questionCodeSystem = buildQuestionCodeSystem();
  const resources = [
    { fullUrl: patientFullUrl, resource: patient },
    { fullUrl: bodyRegionCodeSystem.url, resource: bodyRegionCodeSystem },
    { fullUrl: measureCodeSystem.url, resource: measureCodeSystem },
    { fullUrl: questionCodeSystem.url, resource: questionCodeSystem },
    { fullUrl: QUESTIONNAIRE_URL, resource: questionnaire },
    { fullUrl: `urn:uuid:${response.id}`, resource: questionnaireResponse }
  ];

  const measureMap = [
    ['recovery', 'recovery', 'Recuperação do atleta'],
    ['sleep_hours', 'sleep-hours', 'Horas de sono'],
    ['sleep_quality', 'sleep-quality', 'Qualidade do sono'],
    ['stress', 'stress', 'Nível de estresse'],
    ['muscular_fatigue', 'muscular-fatigue', 'Fadiga muscular'],
    ['hydration', 'hydration', 'Nível de hidratação']
  ];

  for (const [questionCode, observationCode, display] of measureMap) {
    const unit = questionCode === 'sleep_hours'
      ? { system: 'http://unitsofmeasure.org', code: 'h', unit: 'h' }
      : null;
    const observation = buildMeasureObservation({
      response,
      patientFullUrl,
      code: observationCode,
      display,
      value: response.answers[questionCode],
      unit
    });
    resources.push({ fullUrl: `urn:uuid:${observation.id}`, resource: observation });
  }

  for (const pain of response.pains) {
    const observation = buildPainObservation({ response, patientFullUrl, pain });
    if (observation) {
      resources.push({ fullUrl: `urn:uuid:${observation.id}`, resource: observation });
    }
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
