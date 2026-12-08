const db = require('../config/database');

const nameCollator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

function compareAthletes(a, b) {
  return nameCollator.compare(a.nome, b.nome) || a.nome.localeCompare(b.nome) || String(a.id).localeCompare(String(b.id));
}

async function findActiveAthletes() {
  const result = await db.query(
    'SELECT id, nome FROM atleta WHERE ativo = TRUE'
  );
  return result.rows.sort(compareAthletes);
}

async function findAthleteById(id) {
  const result = await db.query('SELECT id, nome, ativo FROM atleta WHERE id = $1', [id]);
  return result.rows[0] || null;
}

module.exports = { findActiveAthletes, findAthleteById, compareAthletes };
