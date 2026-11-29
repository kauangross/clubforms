const { QUESTIONNAIRE_VERSION, QUESTIONNAIRE_URL, QUESTIONS } = require('../../config/questionnaire');
const { PAIN_REGIONS, NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../../config/pain-regions');
const {
  QUESTION_SYSTEM: QUESTION_CODE_SYSTEM,
  BODY_REGION_SYSTEM: BODY_REGION_CODE_SYSTEM
} = require('./codesystems');

function buildQuestionnaireResource() {
  const scalarItems = QUESTIONS.map((question) => ({
    linkId: question.linkId,
    code: [{ system: QUESTION_CODE_SYSTEM, code: question.code }],
    text: question.text,
    type: question.type,
    required: question.required
  }));

  return {
    resourceType: 'Questionnaire',
    id: 'clubforms-wellness',
    url: QUESTIONNAIRE_URL,
    version: QUESTIONNAIRE_VERSION,
    name: 'ClubFormsWellnessQuestionnaire',
    title: 'Questionário de bem-estar do atleta',
    status: 'active',
    subjectType: ['Patient'],
    item: [
      ...scalarItems,
      {
        linkId: 'pain-entry',
        text: 'Dor localizada e intensidade por região',
        type: 'group',
        required: true,
        repeats: true,
        item: [
          {
            linkId: 'body-region',
            text: 'Região corporal',
            type: 'choice',
            required: true,
            answerOption: [
              ...PAIN_REGIONS.map((region) => ({
                valueCoding: {
                  system: BODY_REGION_CODE_SYSTEM,
                  code: region.code,
                  display: region.name
                }
              })),
              { valueCoding: { system: BODY_REGION_CODE_SYSTEM, code: NO_PAIN_CODE, display: '0 – Sem dor' } },
              { valueCoding: { system: BODY_REGION_CODE_SYSTEM, code: OTHER_PAIN_CODE, display: 'Outro' } }
            ]
          },
          {
            linkId: 'pain-intensity',
            text: 'Grau da dor muscular causada pelo exercício',
            type: 'integer'
          },
          {
            linkId: 'other-region-description',
            text: 'Descreva a outra região',
            type: 'string'
          }
        ]
      }
    ]
  };
}

module.exports = { buildQuestionnaireResource };
