// Testa o POST /responses passando pelo parser real do Express (application/x-www-form-urlencoded),
// do mesmo jeito que o navegador envia o formulário. A persistência é substituída por um mock,
// então este teste não precisa de PostgreSQL.
const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../backend/src/app');
const responseService = require('../backend/src/services/response.service');
const athleteRepository = require('../backend/src/repositories/athlete.repository');

const ATHLETE_ID = '2f1b4c2a-7c27-4b54-9c0b-3b8cc7a7fdb1';
const BASE_FIELDS = [
  ['athleteId', ATHLETE_ID],
  ['recovery', '8'],
  ['sleep_hours', '5,5'],
  ['sleep_quality', '6'],
  ['stress', '3'],
  ['muscular_fatigue', '2'],
  ['hydration', '7']
];

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => new Promise((resolve) => server.close(resolve)));

async function postForm(extraFields) {
  const body = new URLSearchParams([...BASE_FIELDS, ...extraFields]);
  const response = await fetch(`${baseUrl}/responses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    redirect: 'manual'
  });
  return {
    status: response.status,
    location: response.headers.get('location'),
    html: await response.text()
  };
}

function mockSubmit(t) {
  return t.mock.method(responseService, 'submitResponse', async () => ({ id: 'mock' }));
}

function mockAthletes(t) {
  return t.mock.method(athleteRepository, 'findActiveAthletes', async () => [
    { id: ATHLETE_ID, nome: 'Atleta Teste' },
    { id: '9d6f3c1e-2b7a-4c5d-8e9f-0a1b2c3d4e5f', nome: 'Outro Atleta' }
  ]);
}

// Valor marcado como selected dentro de <select id="...">.
function selectedValue(html, selectId) {
  const block = html.match(new RegExp(`<select id="${selectId}"[\\s\\S]*?</select>`));
  const selected = block && block[0].match(/<option value="([^"]*)" selected>/);
  return selected ? selected[1] : null;
}

function checkboxTag(html, value) {
  const match = html.match(new RegExp(`<input type="checkbox" name="painRegions" value="${value}"[^>]*>`));
  return match ? match[0] : '';
}

test('aceita somente regiões de código numérico e mantém a intensidade de cada uma', async (t) => {
  const submit = mockSubmit(t);
  const result = await postForm([
    ['painRegions', '1'],
    ['painRegions', '7'],
    ['painIntensity_1', '5'],
    ['painIntensity_7', '9']
  ]);

  assert.equal(result.status, 302);
  assert.equal(result.location, '/?enviado=1');
  assert.equal(submit.mock.callCount(), 1);
  assert.deepEqual(submit.mock.calls[0].arguments[0].pains, [
    { regionCode: '1', intensity: 5, otherDescription: null },
    { regionCode: '7', intensity: 9, otherDescription: null }
  ]);
});

test('aceita uma única região numérica acima de 20', async (t) => {
  const submit = mockSubmit(t);
  const result = await postForm([
    ['painRegions', '22'],
    ['painIntensity_22', '6']
  ]);

  assert.equal(result.location, '/?enviado=1');
  assert.deepEqual(submit.mock.calls[0].arguments[0].pains, [
    { regionCode: '22', intensity: 6, otherDescription: null }
  ]);
});

test('associa corretamente as intensidades quando há códigos numéricos, letras e Outro', async (t) => {
  const submit = mockSubmit(t);
  const result = await postForm([
    ['painRegions', 'A'],
    ['painRegions', '1'],
    ['painRegions', 'OTHER'],
    ['painIntensity_A', '3'],
    ['painIntensity_1', '4'],
    ['painIntensity_OTHER', '2'],
    ['otherPainDescription', 'Pescoço']
  ]);

  assert.equal(result.location, '/?enviado=1');
  assert.deepEqual(submit.mock.calls[0].arguments[0].pains, [
    { regionCode: 'A', intensity: 3, otherDescription: null },
    { regionCode: '1', intensity: 4, otherDescription: null },
    { regionCode: 'OTHER', intensity: 2, otherDescription: 'Pescoço' }
  ]);
});

test('rejeita o envio quando falta a intensidade de uma região e não grava nada', async (t) => {
  const submit = mockSubmit(t);
  mockAthletes(t);
  const result = await postForm([
    ['painRegions', '1'],
    ['painRegions', '7'],
    ['painIntensity_1', '5']
  ]);

  assert.equal(result.status, 422);
  assert.equal(result.location, null, 'não deve redirecionar para uma página vazia');
  assert.match(result.html, /intensidade da dor de Posterior de Coxa Direito/);
  assert.equal(submit.mock.callCount(), 0);
});

test('envio recusado devolve o formulário com todas as respostas preenchidas', async (t) => {
  const submit = mockSubmit(t);
  mockAthletes(t);
  const result = await postForm([
    ['painRegions', '1'],
    ['painRegions', '7'],
    ['painRegions', 'OTHER'],
    ['painIntensity_1', '5'],
    ['painIntensity_OTHER', '2'],
    ['otherPainDescription', 'Pescoço <b>']
  ]);

  assert.equal(result.status, 422);
  assert.equal(submit.mock.callCount(), 0);
  assert.equal(selectedValue(result.html, 'athleteId'), ATHLETE_ID);
  assert.equal(selectedValue(result.html, 'recovery'), '8');
  assert.equal(selectedValue(result.html, 'sleep_quality'), '6');
  assert.equal(selectedValue(result.html, 'stress'), '3');
  assert.equal(selectedValue(result.html, 'muscular_fatigue'), '2');
  assert.equal(selectedValue(result.html, 'hydration'), '7');
  assert.match(result.html, /id="sleep_hours"\s+value="5\.5"/, 'horas de sono com vírgula voltam com ponto');

  assert.match(checkboxTag(result.html, '1'), /data-initial-intensity="5" checked/);
  assert.match(checkboxTag(result.html, '7'), /data-initial-intensity="" checked/);
  assert.match(checkboxTag(result.html, 'OTHER'), /data-initial-intensity="2" checked/);
  assert.doesNotMatch(checkboxTag(result.html, '2'), /checked/);
  assert.doesNotMatch(checkboxTag(result.html, 'NONE'), /checked/);
  assert.match(result.html, /value="Pescoço &lt;b&gt;"/, 'descrição volta preenchida e escapada');
});

test('lista todos os erros do envio, não só o primeiro', async (t) => {
  mockSubmit(t);
  mockAthletes(t);
  const body = new URLSearchParams([
    ['athleteId', ATHLETE_ID],
    ['recovery', '11'],
    ['sleep_hours', '7'],
    ['sleep_quality', '6'],
    ['stress', '3'],
    ['muscular_fatigue', '2'],
    ['hydration', '7']
  ]);
  const response = await fetch(`${baseUrl}/responses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    redirect: 'manual'
  });
  const html = await response.text();

  assert.equal(response.status, 422);
  assert.match(html, /<ul class="error-list">/);
  assert.match(html, /recuperação\?\s*deve estar entre 1 e 10/);
  assert.match(html, /Selecione uma região de dor ou a opção/);
});

test('jogador inexistente devolve o formulário mantendo as demais respostas', async (t) => {
  mockAthletes(t);
  t.mock.method(responseService, 'submitResponse', async () => {
    const error = new Error('O jogador selecionado não está disponível.');
    error.code = 'ATHLETE_NOT_FOUND';
    throw error;
  });
  const result = await postForm([['painRegions', 'NONE']]);

  assert.equal(result.status, 422);
  assert.match(result.html, /O jogador selecionado não está disponível/);
  assert.equal(selectedValue(result.html, 'athleteId'), null);
  assert.equal(selectedValue(result.html, 'recovery'), '8');
  assert.match(checkboxTag(result.html, 'NONE'), /checked/);
});

test('o formulário não exibe mensagens de erro vindas da URL', async (t) => {
  mockAthletes(t);
  const response = await fetch(`${baseUrl}/?erro=${encodeURIComponent('Mensagem falsa no formulário')}`);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.doesNotMatch(html, /Mensagem falsa no formulário/);
  assert.doesNotMatch(html, /class="alert error"/);
});
