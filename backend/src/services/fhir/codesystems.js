const { QUESTIONNAIRE_VERSION, FHIR_BASE_URL } = require('../../config/questionnaire');
const { PAIN_REGIONS, NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../../config/pain-regions');

// O id de cada CodeSystem é também o final da sua URL canônica
// (<FHIR_BASE_URL>/CodeSystem/<id>). Assim o fullUrl usado no Bundle sempre
// termina em /CodeSystem/<id>, como o validador HL7 exige.
// As URLs são as mesmas de antes; mudar um id muda a URL do sistema de códigos.
const CODE_SYSTEM_IDS = Object.freeze({
  bodyRegion: 'body-region',
  measures: 'clubforms-measures',
  questions: 'question'
});

function codeSystemUrl(id) {
  return `${FHIR_BASE_URL}/CodeSystem/${id}`;
}

const BODY_REGION_SYSTEM = codeSystemUrl(CODE_SYSTEM_IDS.bodyRegion);
const MEASURE_SYSTEM = codeSystemUrl(CODE_SYSTEM_IDS.measures);
const QUESTION_SYSTEM = codeSystemUrl(CODE_SYSTEM_IDS.questions);

function buildBodyRegionCodeSystem() {
  return {
    resourceType: 'CodeSystem',
    id: CODE_SYSTEM_IDS.bodyRegion,
    url: BODY_REGION_SYSTEM,
    version: QUESTIONNAIRE_VERSION,
    name: 'ClubFormsBodyRegion',
    title: 'Regiões corporais do ClubForms',
    status: 'active',
    content: 'complete',
    concept: [
      ...PAIN_REGIONS.map((region) => ({ code: region.code, display: region.name })),
      { code: NO_PAIN_CODE, display: '0 – Sem dor' },
      { code: OTHER_PAIN_CODE, display: 'Outro' }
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
    title: 'Indicadores de bem-estar do ClubForms',
    status: 'active',
    content: 'complete',
    concept: [
      { code: 'recovery', display: 'Recuperação do atleta' },
      { code: 'sleep-hours', display: 'Horas de sono' },
      { code: 'sleep-quality', display: 'Qualidade do sono' },
      { code: 'stress', display: 'Nível de estresse' },
      { code: 'muscular-fatigue', display: 'Fadiga muscular' },
      { code: 'hydration', display: 'Nível de hidratação' }
    ]
  };
}

function buildQuestionCodeSystem() {
  return {
    resourceType: 'CodeSystem',
    id: CODE_SYSTEM_IDS.questions,
    url: QUESTION_SYSTEM,
    version: QUESTIONNAIRE_VERSION,
    name: 'ClubFormsQuestions',
    title: 'Códigos de perguntas do ClubForms',
    status: 'active',
    content: 'complete',
    concept: [
      { code: 'recovery', display: 'Recuperação do atleta' },
      { code: 'sleep_hours', display: 'Horas de sono' },
      { code: 'sleep_quality', display: 'Qualidade do sono' },
      { code: 'stress', display: 'Nível de estresse' },
      { code: 'muscular_fatigue', display: 'Fadiga muscular' },
      { code: 'hydration', display: 'Nível de hidratação' },
      { code: 'pain-entry', display: 'Dor localizada e intensidade por região' }
    ]
  };
}

module.exports = {
  CODE_SYSTEM_IDS,
  BODY_REGION_SYSTEM,
  MEASURE_SYSTEM,
  QUESTION_SYSTEM,
  buildBodyRegionCodeSystem,
  buildMeasureCodeSystem,
  buildQuestionCodeSystem
};
