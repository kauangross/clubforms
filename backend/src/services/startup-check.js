const db = require('../config/database');
const { PAIN_REGIONS, NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../config/pain-regions');

// Códigos que o formulário pode enviar. Todos precisam existir em regiao_corporal,
// senão a gravação falha por chave estrangeira.
const EXPECTED_CATALOG_CODES = [...PAIN_REGIONS.map((region) => region.code), NO_PAIN_CODE, OTHER_PAIN_CODE];

const UNDEFINED_TABLE = '42P01';

// Confere, antes de abrir a porta HTTP, se o banco está pronto para receber envios.
// Erros de conexão são lançados; problemas de preparo voltam como { ok: false, message }.
async function checkDatabaseReady() {
  await db.query('SELECT 1');

  let result;
  try {
    result = await db.query(
      'SELECT codigo FROM regiao_corporal WHERE codigo = ANY($1::varchar[])',
      [EXPECTED_CATALOG_CODES]
    );
  } catch (error) {
    if (error.code === UNDEFINED_TABLE) {
      return { ok: false, message: 'As tabelas do ClubForms não existem neste banco. Rode: npm run db:migrate' };
    }
    throw error;
  }

  const found = new Set(result.rows.map((row) => row.codigo));
  const missing = EXPECTED_CATALOG_CODES.filter((code) => !found.has(code));
  if (missing.length) {
    const preview = missing.slice(0, 8).join(', ') + (missing.length > 8 ? ', ...' : '');
    return {
      ok: false,
      message: `Catálogo de regiões corporais incompleto no banco: faltam ${missing.length} de ${EXPECTED_CATALOG_CODES.length} códigos (${preview}). Rode: npm run db:seed`
    };
  }

  return { ok: true };
}

module.exports = { checkDatabaseReady, EXPECTED_CATALOG_CODES };
