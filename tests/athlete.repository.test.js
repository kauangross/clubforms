// Ordenação da lista de atletas do formulário. O banco é substituído por um mock.
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../backend/src/config/database');
const athleteRepository = require('../backend/src/repositories/athlete.repository');

test('lista atletas ativos em ordem alfabética do português', async (t) => {
  const query = t.mock.method(db, 'query', async () => ({
    rows: [
      { id: '1', nome: 'Zé Carlos' },
      { id: '2', nome: 'Álvaro Lima' },
      { id: '3', nome: 'ana Beatriz' },
      { id: '4', nome: 'Atleta 10' },
      { id: '5', nome: 'Atleta 2' },
      { id: '6', nome: 'Bruno Souza' },
      { id: '7', nome: 'Érica Dias' }
    ]
  }));

  const names = (await athleteRepository.findActiveAthletes()).map((athlete) => athlete.nome);

  assert.deepEqual(names, ['Álvaro Lima', 'ana Beatriz', 'Atleta 2', 'Atleta 10', 'Bruno Souza', 'Érica Dias', 'Zé Carlos']);
  assert.match(query.mock.calls[0].arguments[0], /WHERE ativo = TRUE/);
});
