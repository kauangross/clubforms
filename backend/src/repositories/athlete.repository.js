const db = require('../config/database');

// Ordem alfabética em português (acentos e maiúsculas não alteram a posição;
// "Atleta 2" vem antes de "Atleta 10"). Feita aqui, e não com ORDER BY, porque a ordem
// do PostgreSQL depende da collation do banco: na imagem postgres:alpine, por exemplo,
// "Álvaro" iria para o fim da lista.
const nameCollator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

function compareAthletes(a, b) {
  return nameCollator.compare(a.nome, b.nome) || a.nome.localeCompare(b.nome) || String(a.id).localeCompare(String(b.id));
}

async function findActiveAthletes() {
  // Ordem alfabética para o jogador encontrar o próprio nome no campo de seleção.
  // (A decisão de "sem ordenação" do MVP vale para a lista de envios do painel, não para esta lista.)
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
