const test = require('node:test');
const assert = require('node:assert/strict');
const { validateSubmission, extractFormValues } = require('../backend/src/validators/submission.validator');
const { PAIN_REGIONS } = require('../backend/src/config/pain-regions');

const validAnswers = {
  athleteId: '2f1b4c2a-7c27-4b54-9c0b-3b8cc7a7fdb1',
  recovery: '8',
  sleep_hours: '5,5',
  sleep_quality: '6',
  stress: '3',
  muscular_fatigue: '2',
  hydration: '7',
  painRegions: 'NONE'
};

test('catálogo contém exatamente 39 regiões corporais', () => {
  assert.equal(PAIN_REGIONS.length, 39);
});

test('valida resposta sem dor e aceita decimal com vírgula nas horas de sono', () => {
  const result = validateSubmission(validAnswers);
  assert.equal(result.valid, true, result.errors.join('; '));
  assert.equal(result.data.answers.sleep_hours, 5.5);
  assert.deepEqual(result.data.pains, [{ regionCode: 'NONE', intensity: null, otherDescription: null }]);
});

test('rejeita Sem dor combinado com uma região corporal', () => {
  const result = validateSubmission({
    ...validAnswers,
    painRegions: ['NONE', '1']
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => message.includes('cannot be combined')));
});

test('exige uma intensidade para cada região selecionada', () => {
  const result = validateSubmission({
    ...validAnswers,
    painRegions: ['1', '2'],
    painIntensity_1: '4'
  });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => message.includes('Posterior') || message.includes('Anterior')));
});

test('valida descrição e intensidade para Outro', () => {
  const missingDescription = validateSubmission({
    ...validAnswers,
    painRegions: ['OTHER'],
    painIntensity_OTHER: '5'
  });
  assert.equal(missingDescription.valid, false);
  assert.ok(missingDescription.errors.some((message) => message.includes('Describe the region')));

  const validOther = validateSubmission({
    ...validAnswers,
    painRegions: ['OTHER'],
    painIntensity_OTHER: '5',
    otherPainDescription: 'Região de exemplo'
  });
  assert.equal(validOther.valid, true, validOther.errors.join('; '));
});

test('extrai os valores enviados para repreencher o formulário', () => {
  const values = extractFormValues({
    ...validAnswers,
    painRegions: ['1', 'OTHER', '1', { invalido: true }],
    painIntensity_1: '4',
    painIntensity_OTHER: ['3', '9'],
    otherPainDescription: '  Pescoço  '
  });
  assert.equal(values.athleteId, validAnswers.athleteId);
  assert.equal(values.answers.recovery, '8');
  assert.equal(values.answers.sleep_hours, '5.5');
  assert.deepEqual(values.painRegions, ['1', 'OTHER']);
  assert.deepEqual(values.painIntensities, { 1: '4', OTHER: '3' });
  assert.equal(values.otherPainDescription, 'Pescoço');
});

test('extrai valores vazios de um corpo vazio sem lançar erro', () => {
  const values = extractFormValues({});
  assert.equal(values.athleteId, '');
  assert.equal(values.answers.recovery, '');
  assert.deepEqual(values.painRegions, []);
});
