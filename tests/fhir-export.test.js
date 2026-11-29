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
  assert.ok(httpEntries.length >= 4, 'CodeSystems e Questionnaire usam URL canônica');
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
