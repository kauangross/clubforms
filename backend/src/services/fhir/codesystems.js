const { QUESTIONNAIRE_VERSION, FHIR_BASE_URL, QUESTIONS } = require('../../config/questionnaire');
const { PAIN_REGIONS, NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../../config/pain-regions');
const { scaleDefinition } = require('./scale');

const CODE_SYSTEM_IDS = Object.freeze({
  bodyRegion: 'body-region',
  measures: 'clubforms-measures'
});

function codeSystemUrl(id) {
  return `${FHIR_BASE_URL}/CodeSystem/${id}`;
}

const BODY_REGION_SYSTEM = codeSystemUrl(CODE_SYSTEM_IDS.bodyRegion);
const MEASURE_SYSTEM = codeSystemUrl(CODE_SYSTEM_IDS.measures);

const PAIN_SEVERITY_CODING = Object.freeze({
  system: 'http://loinc.org',
  code: '72514-3',
  display: 'Pain severity - 0-10 verbal numeric rating [Score] - Reported'
});

const MEASURE_CONCEPTS = Object.freeze({
  recovery: Object.freeze({ code: 'recovery', display: 'Athlete recovery', unit: '{score}' }),
  sleep_hours: Object.freeze({ code: 'sleep-hours', display: 'Sleep hours', unit: 'h' }),
  sleep_quality: Object.freeze({ code: 'sleep-quality', display: 'Sleep quality', unit: '{score}' }),
  stress: Object.freeze({ code: 'stress', display: 'Stress level', unit: '{score}' }),
  muscular_fatigue: Object.freeze({ code: 'muscular-fatigue', display: 'Muscle fatigue', unit: '{score}' }),
  hydration: Object.freeze({ code: 'hydration', display: 'Hydration level', unit: '{score}' })
});

function measureConcept(question) {
  const concept = MEASURE_CONCEPTS[question.code];
  if (!concept) throw new Error(`Pergunta sem código FHIR em MEASURE_CONCEPTS: ${question.code}`);
  return concept;
}

function buildBodyRegionCodeSystem() {
  return {
    resourceType: 'CodeSystem',
    id: CODE_SYSTEM_IDS.bodyRegion,
    url: BODY_REGION_SYSTEM,
    version: QUESTIONNAIRE_VERSION,
    name: 'ClubFormsBodyRegion',
    title: 'ClubForms body regions',
    status: 'active',
    content: 'complete',
    concept: [
      ...PAIN_REGIONS.map((region) => ({ code: region.code, display: region.name })),
      {
        code: NO_PAIN_CODE,
        display: '0 – No pain',
        definition: 'The athlete reported no pain. Not a body region and never used as bodySite.'
      },
      {
        code: OTHER_PAIN_CODE,
        display: 'Other',
        definition: 'A region outside the catalogue, described in free text by the athlete.'
      }
    ]
  };
}

function buildMeasureCodeSystem() {
  return {
    resourceType: 'CodeSystem',
    id: CODE_SYSTEM_IDS.measures,
    url: MEASURE_SYSTEM,
    version: QUESTIONNAIRE_VERSION,
    name: 'ClubFormsMeasures',
    title: 'ClubForms wellness indicators',
    status: 'active',
    content: 'complete',
    concept: QUESTIONS.map((question) => {
      const { code, display, unit } = measureConcept(question);
      return { code, display, definition: scaleDefinition(question, unit) };
    })
  };
}

module.exports = {
  CODE_SYSTEM_IDS,
  BODY_REGION_SYSTEM,
  MEASURE_SYSTEM,
  PAIN_SEVERITY_CODING,
  MEASURE_CONCEPTS,
  measureConcept,
  buildBodyRegionCodeSystem,
  buildMeasureCodeSystem
};
