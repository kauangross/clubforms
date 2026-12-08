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
    title: 'Athlete wellness questionnaire',
    status: 'active',
    subjectType: ['Patient'],
    item: [
      ...scalarItems,
      {
        linkId: 'pain-entry',
        text: 'Localized pain and grade by region',
        type: 'group',
        required: true,
        repeats: true,
        item: [
          {
            linkId: 'body-region',
            text: 'Body region',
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
              { valueCoding: { system: BODY_REGION_CODE_SYSTEM, code: NO_PAIN_CODE, display: '0 – No pain' } },
              { valueCoding: { system: BODY_REGION_CODE_SYSTEM, code: OTHER_PAIN_CODE, display: 'Other' } }
            ]
          },
          {
            extension: scaleExtensions({
              type: 'integer',
              min: PAIN_QUESTION.intensityMin,
              max: PAIN_QUESTION.intensityMax
            }),
            linkId: 'pain-intensity',
            code: [{ ...PAIN_SEVERITY_CODING }],
            text: 'Grade of muscle pain caused by exercise',
            type: 'integer',
            enableWhen: [{ question: 'body-region', operator: '!=', answerCoding: bodyRegionAnswer(NO_PAIN_CODE) }],
            required: true
          },
          {
            linkId: 'other-region-description',
            text: 'Describe the other region',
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
