const QUESTIONNAIRE_VERSION = '1.0.0';
const FHIR_BASE_URL = (process.env.FHIR_BASE_URL || 'https://clubforms.example/fhir').replace(/\/+$/, '');
const QUESTIONNAIRE_URL = `${FHIR_BASE_URL}/Questionnaire/clubforms-wellness`;

const QUESTIONS = [
  {
    code: 'recovery',
    linkId: 'recovery',
    text: 'Como está sua recuperação?',
    type: 'integer',
    min: 1,
    max: 10,
    required: true,
    scaleLabel: 'Escala de 1 a 10'
  },
  {
    code: 'sleep_hours',
    linkId: 'sleep-hours',
    text: 'Quantas horas você dormiu na última noite?',
    type: 'decimal',
    min: 1,
    max: 10,
    step: 0.1,
    required: true,
    scaleLabel: 'Valor numérico em horas (conforme a escala 1–10 documentada)'
  },
  {
    code: 'sleep_quality',
    linkId: 'sleep-quality',
    text: 'Qual a qualidade do seu sono?',
    type: 'integer',
    min: 1,
    max: 7,
    required: true,
    scaleLabel: 'Escala de 1 a 7'
  },
  {
    code: 'stress',
    linkId: 'stress',
    text: 'Qual seu nível de estresse hoje?',
    type: 'integer',
    min: 1,
    max: 7,
    required: true,
    scaleLabel: 'Escala de 1 a 7'
  },
  {
    code: 'muscular_fatigue',
    linkId: 'muscular-fatigue',
    text: 'Qual seu nível de fadiga muscular?',
    type: 'integer',
    min: 1,
    max: 7,
    required: true,
    scaleLabel: 'Escala de 1 a 7'
  },
  {
    code: 'hydration',
    linkId: 'hydration',
    text: 'Qual seu nível de hidratação?',
    type: 'integer',
    min: 1,
    max: 8,
    required: true,
    scaleLabel: 'Escala de 1 a 8'
  }
];

const PAIN_QUESTION = {
  linkId: 'pain-entry',
  text: 'Dor localizada',
  intensityText: 'Se sente dor muscular causada pelo exercício, qual o grau?',
  // Usados pela validação do envio e pelo Questionnaire FHIR (minValue/maxValue/maxLength).
  intensityMin: 1,
  intensityMax: 10,
  otherDescriptionMaxLength: 120
};

module.exports = {
  QUESTIONNAIRE_VERSION,
  QUESTIONNAIRE_URL,
  FHIR_BASE_URL,
  QUESTIONS,
  PAIN_QUESTION
};
