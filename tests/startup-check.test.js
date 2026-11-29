// Testa a verificação feita antes de o servidor abrir a porta HTTP.
// O acesso ao banco é substituído por um mock; não precisa de PostgreSQL.
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../backend/src/config/database');
const { checkDatabaseReady, EXPECTED_CATALOG_CODES } = require('../backend/src/services/startup-check');

function mockCatalog(t, codes) {
  return t.mock.method(db, 'query', async (sql) => {
    if (sql === 'SELECT 1') return { rows: [{ '?column?': 1 }] };
    return { rows: codes.map((codigo) => ({ codigo })) };
  });
}

test('espera os 39 códigos de região mais NONE e OTHER', () => {
  assert.equal(EXPECTED_CATALOG_CODES.length, 41);
  assert.ok(EXPECTED_CATALOG_CODES.includes('NONE'));
  assert.ok(EXPECTED_CATALOG_CODES.includes('OTHER'));
});

test('banco pronto quando o catálogo está completo', async (t) => {
  mockCatalog(t, EXPECTED_CATALOG_CODES);
  assert.deepEqual(await checkDatabaseReady(), { ok: true });
});

test('catálogo vazio orienta a rodar npm run db:seed', async (t) => {
  mockCatalog(t, []);
  const result = await checkDatabaseReady();
  assert.equal(result.ok, false);
  assert.match(result.message, /faltam 41 de 41/);
  assert.match(result.message, /npm run db:seed/);
});

test('catálogo parcial informa quais códigos faltam', async (t) => {
  mockCatalog(t, EXPECTED_CATALOG_CODES.filter((code) => code !== 'OTHER' && code !== 'F'));
  const result = await checkDatabaseReady();
  assert.equal(result.ok, false);
  assert.match(result.message, /faltam 2 de 41 códigos \(F, OTHER\)/);
});

test('tabelas inexistentes orientam a rodar npm run db:migrate', async (t) => {
  t.mock.method(db, 'query', async (sql) => {
    if (sql === 'SELECT 1') return { rows: [] };
    const error = new Error('relation "regiao_corporal" does not exist');
    error.code = '42P01';
    throw error;
  });
  const result = await checkDatabaseReady();
  assert.equal(result.ok, false);
  assert.match(result.message, /npm run db:migrate/);
});

test('falha de conexão é propagada', async (t) => {
  t.mock.method(db, 'query', async () => {
    throw new Error('connect ECONNREFUSED');
  });
  await assert.rejects(checkDatabaseReady(), /ECONNREFUSED/);
});
