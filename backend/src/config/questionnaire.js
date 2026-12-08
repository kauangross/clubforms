const QUESTIONNAIRE_VERSION = '1.0.0';
const FHIR_BASE_URL = (process.env.FHIR_BASE_URL || 'https://clubforms.example/fhir').replace(/\/+$/, '');
const QUESTIONNAIRE_URL = `${FHIR_BASE_URL}/Questionnaire/clubforms-wellness`;

const QUESTIONS = [
  {
    code: 'recovery',
    label: 'Recovery',
    linkId: 'recovery',
    text: 'How is your recovery?',
    type: 'integer',
    min: 1,
    max: 10,
    required: true,
    scaleLabel: 'Scale of 1 to 10'
  },
  {
    code: 'sleep_hours',
    label: 'Sleep hours',
    linkId: 'sleep-hours',
    text: 'How many hours did you sleep last night?',
    type: 'decimal',
    min: 1,
    max: 10,
    step: 0.1,
    required: true,
    scaleLabel: 'Number of hours (documented scale 1–10)'
  },
  {
    code: 'sleep_quality',
    label: 'Sleep quality',
    linkId: 'sleep-quality',
    text: 'How good was your sleep?',
    type: 'integer',
    min: 1,
    max: 7,
    required: true,
    scaleLabel: 'Scale of 1 to 7'
  },
  {
    code: 'stress',
    label: 'Stress',
    linkId: 'stress',
    text: 'What is your stress level today?',
    type: 'integer',
    min: 1,
    max: 7,
    required: true,
    scaleLabel: 'Scale of 1 to 7'
  },
  {
    code: 'muscular_fatigue',
    label: 'Muscle fatigue',
    linkId: 'muscular-fatigue',
    text: 'What is your muscle fatigue level?',
    type: 'integer',
    min: 1,
    max: 7,
    required: true,
    scaleLabel: 'Scale of 1 to 7'
  },
  {
    code: 'hydration',
    label: 'Hydration',
    linkId: 'hydration',
    text: 'What is your hydration level?',
    type: 'integer',
    min: 1,
    max: 8,
    required: true,
    scaleLabel: 'Scale of 1 to 8'
  }
];

const PAIN_QUESTION = {
  linkId: 'pain-entry',
  text: 'Localized pain',
  intensityText: 'If you feel muscle pain caused by exercise, what is the grade?',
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
