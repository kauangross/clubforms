const { QUESTIONNAIRE_VERSION, QUESTIONNAIRE_URL, QUESTIONS, PAIN_QUESTION } = require('../../config/questionnaire');
const { PAIN_REGIONS, NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../../config/pain-regions');
const {
  MEASURE_SYSTEM,
  BODY_REGION_SYSTEM: BODY_REGION_CODE_SYSTEM,
  PAIN_SEVERITY_CODING,
  measureConcept
} = require('./codesystems');
const { scaleExtensions } = require('./scale');

function bodyRegionAnswer(code) {
  return { system: BODY_REGION_CODE_SYSTEM, code };
}

function buildQuestionnaireResource() {
  const scalarItems = QUESTIONS.map((question) => {
    const { code, display } = measureConcept(question);
    return {
      extension: scaleExtensions(question),
      linkId: question.linkId,
      // Mesmo código da Observation gerada a partir desta pergunta.
      code: [{ system: MEASURE_SYSTEM, code, display }],
      text: question.text,
      type: question.type,
      required: question.required
    };
  });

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
            // Grau obrigatório para toda região marcada, exceto "0 – Sem dor".
            extension: scaleExtensions({
              type: 'integer',
              min: PAIN_QUESTION.intensityMin,
              max: PAIN_QUESTION.intensityMax
            }),
            linkId: 'pain-intensity',
            code: [{ ...PAIN_SEVERITY_CODING }],
            text: 'Grau da dor muscular causada pelo exercício',
            type: 'integer',
            enableWhen: [{ question: 'body-region', operator: '!=', answerCoding: bodyRegionAnswer(NO_PAIN_CODE) }],
            required: true
          },
          {
            // Só aparece, e passa a ser obrigatória, quando a região é "Outro".
            linkId: 'other-region-description',
            text: 'Descreva a outra região',
            type: 'string',
            enableWhen: [{ question: 'body-region', operator: '=', answerCoding: bodyRegionAnswer(OTHER_PAIN_CODE) }],
            required: true,
            maxLength: PAIN_QUESTION.otherDescriptionMaxLength
          }
        ]
      }
    ]
  };
}

module.exports = { buildQuestionnaireResource };
