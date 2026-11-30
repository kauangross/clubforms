const test = require('node:test');
const assert = require('node:assert/strict');
const { buildFhirBundle } = require('../backend/src/services/fhir/export.service');

const response = {
  id: 'b1f5dff2-3181-44d6-a23b-4e1a6a7ad4ac',
  atleta_id: '2f1b4c2a-7c27-4b54-9c0b-3b8cc7a7fdb1',
  submitted_at: '2026-11-08T12:00:00.000Z',
  questionnaire_version: '1.0.0',
  answers: {
    recovery: 8,
    sleep_hours: 5.5,
    sleep_quality: 6,
    stress: 3,
    muscular_fatigue: 2,
    hydration: 7
  },
  pains: [
    { regiao_codigo: '1', region_name: 'Anterior de Coxa Direito', intensidade: 5, descricao_outro: null },
    { regiao_codigo: 'OTHER', region_name: 'Outro', intensidade: 3, descricao_outro: 'Região de exemplo' }
  ]
};

test('gera Bundle FHIR com Patient, Questionnaire, QuestionnaireResponse e Observations', () => {
  const bundle = buildFhirBundle(response);
  assert.equal(bundle.resourceType, 'Bundle');
  assert.equal(bundle.type, 'collection');
  const types = bundle.entry.map((entry) => entry.resource.resourceType);
  assert.ok(types.includes('Patient'));
  assert.ok(types.includes('Questionnaire'));
  assert.ok(types.includes('QuestionnaireResponse'));
  assert.ok(types.includes('Observation'));
  assert.ok(types.includes('CodeSystem'));
  const patient = bundle.entry.find((entry) => entry.resource.resourceType === 'Patient').resource;
  assert.equal(patient.name, undefined, 'Patient deve ser pseudonimizado no export inicial.');
  const painObservations = bundle.entry
    .filter((entry) => entry.resource.resourceType === 'Observation')
    .filter((entry) => entry.resource.code?.coding?.some((coding) => coding.code === '72514-3'));
  assert.equal(painObservations.length, 2);

  const questionnaire = bundle.entry.find((entry) => entry.resource.resourceType === 'Questionnaire').resource;
  const painGroupDefinition = questionnaire.item.find((item) => item.linkId === 'pain-entry');
  assert.equal(painGroupDefinition.repeats, true);
  assert.equal(painGroupDefinition.required, true);

  const questionnaireResponse = bundle.entry
    .find((entry) => entry.resource.resourceType === 'QuestionnaireResponse').resource;
  const repeatedPainEntries = questionnaireResponse.item.filter((item) => item.linkId === 'pain-entry');
  assert.equal(repeatedPainEntries.length, 2, 'cada região deve ser representada como uma entrada repetida');
  assert.ok(repeatedPainEntries.every((item) => item.item.some((child) => child.linkId === 'pain-intensity')));
});

const { uuidV5 } = require('../backend/src/services/fhir/ids');

test('fullUrl de recursos com URL http termina em /<Tipo>/<id>', () => {
  const bundle = buildFhirBundle(response);
  const httpEntries = bundle.entry.filter((entry) => entry.fullUrl.startsWith('http'));
  assert.equal(httpEntries.length, 3, 'os dois CodeSystems e o Questionnaire usam URL canônica');
  for (const { fullUrl, resource } of httpEntries) {
    assert.ok(
      fullUrl.endsWith(`/${resource.resourceType}/${resource.id}`),
      `fullUrl ${fullUrl} não corresponde a ${resource.resourceType}/${resource.id}`
    );
  }
});

test('entradas urn:uuid usam o mesmo id do recurso', () => {
  const bundle = buildFhirBundle(response);
  for (const { fullUrl, resource } of bundle.entry.filter((entry) => entry.fullUrl.startsWith('urn:uuid:'))) {
    assert.equal(fullUrl, `urn:uuid:${resource.id}`);
  }
});

test('exportar a mesma resposta duas vezes gera os mesmos ids', () => {
  const ids = (bundle) => [bundle.id, ...bundle.entry.map((entry) => entry.fullUrl)];
  assert.deepEqual(ids(buildFhirBundle(response)), ids(buildFhirBundle(response)));
});

test('ids são únicos no Bundle e diferentes entre respostas', () => {
  const first = buildFhirBundle(response);
  const fullUrls = first.entry.map((entry) => entry.fullUrl);
  assert.equal(new Set(fullUrls).size, fullUrls.length, 'nenhum fullUrl repetido no Bundle');

  const other = buildFhirBundle({ ...response, id: '0e6b2f4a-93c1-4f0e-a8a9-2d5c7e1b3f60' });
  const observationIds = (bundle) => bundle.entry
    .filter((entry) => entry.resource.resourceType === 'Observation')
    .map((entry) => entry.resource.id);
  assert.notEqual(first.id, other.id);
  const shared = observationIds(first).filter((id) => observationIds(other).includes(id));
  assert.deepEqual(shared, [], 'Observations de respostas diferentes não podem compartilhar id');
});

test('uuidV5 segue o padrão (vetor de referência)', () => {
  assert.equal(
    uuidV5('python.org', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'),
    '886313e1-3b8a-5372-9b90-0c9aee199e5d'
  );
});

// ---- Coerência do Questionnaire com a validação do envio e com as Observations ----
const { QUESTIONS, PAIN_QUESTION } = require('../backend/src/config/questionnaire');
const { derivedResourceId } = require('../backend/src/services/fhir/ids');

const resourcesOf = (bundle, type) => bundle.entry
  .filter((entry) => entry.resource.resourceType === type)
  .map((entry) => entry.resource);
const extensionValue = (item, name) => {
  const extension = (item.extension || [])
    .find((ext) => ext.url === `http://hl7.org/fhir/StructureDefinition/${name}`);
  return extension && (extension.valueInteger ?? extension.valueDecimal);
};
const painItem = (questionnaire, linkId) => questionnaire.item
  .find((item) => item.linkId === 'pain-entry').item
  .find((item) => item.linkId === linkId);

test('pergunta e Observation usam o mesmo código, de um único CodeSystem de indicadores', () => {
  const bundle = buildFhirBundle(response);
  assert.deepEqual(resourcesOf(bundle, 'CodeSystem').map((cs) => cs.id).sort(), ['body-region', 'clubforms-measures']);
  const [questionnaire] = resourcesOf(bundle, 'Questionnaire');
  const observations = resourcesOf(bundle, 'Observation');
  for (const question of QUESTIONS) {
    const [itemCode] = questionnaire.item.find((item) => item.linkId === question.linkId).code;
    const observation = observations.find((obs) => obs.code.coding[0].code === itemCode.code);
    assert.ok(observation, `nenhuma Observation com o código da pergunta ${question.linkId}`);
    assert.equal(observation.code.coding[0].system, itemCode.system);
  }
  const intensityCode = painItem(questionnaire, 'pain-intensity').code[0];
  const painObservation = observations.find((obs) => obs.bodySite);
  assert.deepEqual(painObservation.code.coding[0], intensityCode, 'item de grau e Observation de dor usam o mesmo LOINC');
});

test('todo código de CodeSystem local usado no Bundle existe nele, com o mesmo display', () => {
  const bundle = buildFhirBundle(response);
  const systems = new Map(resourcesOf(bundle, 'CodeSystem')
    .map((cs) => [cs.url, new Map(cs.concept.map((concept) => [concept.code, concept.display]))]));
  let checked = 0;
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    if (systems.has(node.system) && node.code !== undefined && node.resourceType === undefined) {
      checked += 1;
      const concepts = systems.get(node.system);
      assert.ok(concepts.has(node.code), `código ${node.code} não existe em ${node.system}`);
      if (node.display) assert.equal(node.display, concepts.get(node.code));
    }
    Object.values(node).forEach(visit);
  };
  bundle.entry.filter((entry) => entry.resource.resourceType !== 'CodeSystem').forEach(visit);
  assert.ok(checked > 0);
});

test('escalas do formulário estão no Questionnaire (minValue/maxValue/maxDecimalPlaces)', () => {
  const [questionnaire] = resourcesOf(buildFhirBundle(response), 'Questionnaire');
  for (const question of QUESTIONS) {
    const item = questionnaire.item.find((candidate) => candidate.linkId === question.linkId);
    assert.equal(extensionValue(item, 'minValue'), question.min, `${question.linkId}: minValue`);
    assert.equal(extensionValue(item, 'maxValue'), question.max, `${question.linkId}: maxValue`);
  }
  const sleepHours = questionnaire.item.find((item) => item.linkId === 'sleep-hours');
  assert.equal(extensionValue(sleepHours, 'maxDecimalPlaces'), 1);
  assert.ok(sleepHours.extension.every((ext) => !('valueInteger' in ext) || ext.url.endsWith('maxDecimalPlaces')),
    'limites de item decimal usam valueDecimal');
  const intensity = painItem(questionnaire, 'pain-intensity');
  assert.equal(extensionValue(intensity, 'minValue'), PAIN_QUESTION.intensityMin);
  assert.equal(extensionValue(intensity, 'maxValue'), PAIN_QUESTION.intensityMax);
});

test('regras da dor estão no Questionnaire (enableWhen e required)', () => {
  const [questionnaire] = resourcesOf(buildFhirBundle(response), 'Questionnaire');
  const intensity = painItem(questionnaire, 'pain-intensity');
  assert.equal(intensity.required, true);
  assert.deepEqual(intensity.code.map((coding) => coding.code), ['72514-3']);
  assert.deepEqual(intensity.enableWhen.map(({ question, operator, answerCoding }) => [question, operator, answerCoding.code]),
    [['body-region', '!=', 'NONE']]);
  const other = painItem(questionnaire, 'other-region-description');
  assert.equal(other.required, true);
  assert.equal(other.maxLength, PAIN_QUESTION.otherDescriptionMaxLength);
  assert.deepEqual(other.enableWhen.map(({ question, operator, answerCoding }) => [question, operator, answerCoding.code]),
    [['body-region', '=', 'OTHER']]);
});

test('o atleta é author e source da resposta e performer das Observations', () => {
  const bundle = buildFhirBundle(response);
  const patientReference = `urn:uuid:${response.atleta_id}`;
  const [questionnaireResponse] = resourcesOf(bundle, 'QuestionnaireResponse');
  assert.deepEqual(questionnaireResponse.author, { reference: patientReference });
  assert.deepEqual(questionnaireResponse.source, { reference: patientReference });
  for (const observation of resourcesOf(bundle, 'Observation')) {
    assert.deepEqual(observation.performer, [{ reference: patientReference }]);
  }
});

test('todas as Observations usam valueQuantity com unidade UCUM', () => {
  for (const observation of resourcesOf(buildFhirBundle(response), 'Observation')) {
    assert.equal(observation.valueInteger, undefined);
    assert.equal(observation.valueQuantity.system, 'http://unitsofmeasure.org');
    const expectedUnit = observation.code.coding[0].code === 'sleep-hours' ? 'h' : '{score}';
    assert.equal(observation.valueQuantity.code, expectedUnit);
  }
});

test('"0 – Sem dor" vira grau 0 sem bodySite, e a resposta não tem grau', () => {
  const noPain = {
    ...response,
    pains: [{ regiao_codigo: 'NONE', region_name: '0 – Sem dor', intensidade: null, descricao_outro: null }]
  };
  const bundle = buildFhirBundle(noPain);
  const painObservations = resourcesOf(bundle, 'Observation')
    .filter((observation) => observation.code.coding[0].code === '72514-3');
  assert.equal(painObservations.length, 1);
  assert.equal(painObservations[0].valueQuantity.value, 0);
  assert.equal(painObservations[0].bodySite, undefined, 'NONE não é região do corpo');
  const [questionnaireResponse] = resourcesOf(bundle, 'QuestionnaireResponse');
  const painEntry = questionnaireResponse.item.find((item) => item.linkId === 'pain-entry');
  assert.deepEqual(painEntry.item.map((item) => item.linkId), ['body-region']);
});

test('ids do Bundle e das Observations continuam os mesmos das exportações anteriores', () => {
  // Valores gerados pela versão anterior do exportador para esta mesma resposta.
  const bundle = buildFhirBundle(response);
  assert.equal(bundle.id, '2260b26f-3b2b-5353-97a1-aa320e5fc04f');
  assert.deepEqual(resourcesOf(bundle, 'Observation').map((observation) => observation.id), [
    '676ddc3d-3821-57be-9e12-fdbce2fc75f8', // recovery
    '2b6805a9-5392-5912-9cfa-bf56125bc3b5', // sleep-hours
    '53085e7b-6d5e-5810-9dcf-f640a29fa44b', // sleep-quality
    '950e29cd-14a7-572f-915e-1fb096a50cec', // stress
    '9cc10f44-6ab7-5ad7-b246-8730adf13d28', // muscular-fatigue
    '532d4c08-e7f2-5e15-9ec6-822a5cb34bf5', // hydration
    '77b300ab-0e68-5bd3-9c99-b1e61c27df41', // dor, região 1
    '90d6d623-6147-5dd4-857d-8b783412e321' // dor, Outro
  ]);
  assert.equal(
    resourcesOf(bundle, 'Observation')[0].id,
    derivedResourceId(response.id, 'Observation', 'measure', 'recovery')
  );
});
