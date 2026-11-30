const { QUESTIONNAIRE_VERSION, FHIR_BASE_URL, QUESTIONS } = require('../../config/questionnaire');
const { PAIN_REGIONS, NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../../config/pain-regions');
const { scaleDefinition } = require('./scale');

// O id de cada CodeSystem é também o final da sua URL canônica
// (<FHIR_BASE_URL>/CodeSystem/<id>). Assim o fullUrl usado no Bundle sempre
// termina em /CodeSystem/<id>, como o validador HL7 exige.
// Mudar um id muda a URL do sistema de códigos.
const CODE_SYSTEM_IDS = Object.freeze({
  bodyRegion: 'body-region',
  measures: 'clubforms-measures'
});

function codeSystemUrl(id) {
  return `${FHIR_BASE_URL}/CodeSystem/${id}`;
}

const BODY_REGION_SYSTEM = codeSystemUrl(CODE_SYSTEM_IDS.bodyRegion);
const MEASURE_SYSTEM = codeSystemUrl(CODE_SYSTEM_IDS.measures);

// Grau de dor (LOINC): o mesmo código no item "pain-intensity" e nas Observations de dor.
const PAIN_SEVERITY_CODING = Object.freeze({
  system: 'http://loinc.org',
  code: '72514-3',
  display: 'Pain severity - 0-10 verbal numeric rating [Score] - Reported'
});

// Um código por indicador, o mesmo na pergunta (Questionnaire.item.code) e na
// Observation extraída dela (Observation.code), como na extração do SDC.
// Chave: código interno da pergunta em config/questionnaire.js.
// O código também compõe o id determinístico da Observation: não alterar.
// unit: unidade UCUM do valueQuantity da Observation.
const MEASURE_CONCEPTS = Object.freeze({
  recovery: Object.freeze({ code: 'recovery', display: 'Recuperação do atleta', unit: '{score}' }),
  sleep_hours: Object.freeze({ code: 'sleep-hours', display: 'Horas de sono', unit: 'h' }),
  sleep_quality: Object.freeze({ code: 'sleep-quality', display: 'Qualidade do sono', unit: '{score}' }),
  stress: Object.freeze({ code: 'stress', display: 'Nível de estresse', unit: '{score}' }),
  muscular_fatigue: Object.freeze({ code: 'muscular-fatigue', display: 'Fadiga muscular', unit: '{score}' }),
  hydration: Object.freeze({ code: 'hydration', display: 'Nível de hidratação', unit: '{score}' })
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
    title: 'Regiões corporais do ClubForms',
    status: 'active',
    content: 'complete',
    concept: [
      ...PAIN_REGIONS.map((region) => ({ code: region.code, display: region.name })),
      {
        code: NO_PAIN_CODE,
        display: '0 – Sem dor',
        definition: 'O atleta informou que não sente dor. Não é uma região do corpo e nunca é usado como bodySite.'
      },
      {
        code: OTHER_PAIN_CODE,
        display: 'Outro',
        definition: 'Região fora do catálogo, descrita em texto livre pelo atleta.'
      }
    ]
  };
}

// Indicadores de bem-estar: códigos usados nas perguntas e nas Observations.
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
