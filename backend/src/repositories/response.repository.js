const db = require('../config/database');
const { QUESTIONNAIRE_VERSION } = require('../config/questionnaire');

async function createResponse({ athleteId, answers, pains }) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const athlete = await client.query(
      'SELECT id FROM atleta WHERE id = $1 AND ativo = TRUE FOR SHARE',
      [athleteId]
    );
    if (!athlete.rowCount) {
      const error = new Error('O jogador selecionado não está disponível.');
      error.code = 'ATHLETE_NOT_FOUND';
      throw error;
    }

    const created = await client.query(
      `INSERT INTO resposta_questionario (atleta_id, questionnaire_version)
       VALUES ($1, $2)
       RETURNING id, submitted_at`,
      [athleteId, QUESTIONNAIRE_VERSION]
    );
    const response = created.rows[0];

    for (const [questionCode, answerValue] of Object.entries(answers)) {
      await client.query(
        `INSERT INTO resposta_pergunta (resposta_id, question_code, answer_value)
         VALUES ($1, $2, $3::jsonb)`,
        [response.id, questionCode, JSON.stringify(answerValue)]
      );
    }

    for (const pain of pains) {
      await client.query(
        `INSERT INTO resposta_dor
           (resposta_id, regiao_codigo, intensidade, descricao_outro)
         VALUES ($1, $2, $3, $4)`,
        [response.id, pain.regionCode, pain.intensity, pain.otherDescription]
      );
    }

    await client.query('COMMIT');
    return response;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function findAllActiveResponses() {
  // Sem ORDER BY de propósito: o MVP não define ordenação da lista.
  const result = await db.query(
    `SELECT r.id, r.atleta_id, r.submitted_at, a.nome AS athlete_name
     FROM resposta_questionario r
     JOIN atleta a ON a.id = r.atleta_id
     WHERE r.deleted_at IS NULL`
  );
  return result.rows;
}

async function findActiveResponseById(id) {
  const responseResult = await db.query(
    `SELECT r.id, r.atleta_id, r.questionnaire_version, r.submitted_at,
            a.nome AS athlete_name
     FROM resposta_questionario r
     JOIN atleta a ON a.id = r.atleta_id
     WHERE r.id = $1 AND r.deleted_at IS NULL`,
    [id]
  );

  if (!responseResult.rowCount) return null;

  const [answersResult, painsResult] = await Promise.all([
    db.query(
      `SELECT question_code, answer_value
       FROM resposta_pergunta
       WHERE resposta_id = $1`,
      [id]
    ),
    db.query(
      `SELECT d.regiao_codigo, d.intensidade, d.descricao_outro,
              g.nome AS region_name, g.tipo AS region_type
       FROM resposta_dor d
       JOIN regiao_corporal g ON g.codigo = d.regiao_codigo
       WHERE d.resposta_id = $1`,
      [id]
    )
  ]);

  const answers = Object.fromEntries(
    answersResult.rows.map((row) => [row.question_code, row.answer_value])
  );

  return {
    ...responseResult.rows[0],
    answers,
    pains: painsResult.rows
  };
}

const CLUB_TIME_ZONE = 'America/Sao_Paulo';

// Envios ativos de um atleta nos últimos `days` dias até `endDate` (AAAA-MM-DD, data local
// do clube), em ordem de envio, com as respostas e as dores de cada um.
async function findAthleteHistory(athleteId, { endDate, days }) {
  const responsesResult = await db.query(
    `SELECT r.id, r.submitted_at,
            to_char(r.submitted_at AT TIME ZONE $4, 'YYYY-MM-DD') AS dia
     FROM resposta_questionario r
     WHERE r.atleta_id = $1
       AND r.deleted_at IS NULL
       AND r.submitted_at >= (($2::date - $3::int)::timestamp AT TIME ZONE $4)
       AND r.submitted_at < (($2::date + 1)::timestamp AT TIME ZONE $4)
     ORDER BY r.submitted_at`,
    [athleteId, endDate, days - 1, CLUB_TIME_ZONE]
  );
  const ids = responsesResult.rows.map((row) => row.id);
  if (!ids.length) return [];

  const [answersResult, painsResult] = await Promise.all([
    db.query(
      'SELECT resposta_id, question_code, answer_value FROM resposta_pergunta WHERE resposta_id = ANY($1::uuid[])',
      [ids]
    ),
    db.query(
      `SELECT d.resposta_id, d.regiao_codigo, d.intensidade, d.descricao_outro, g.nome AS region_name
       FROM resposta_dor d
       JOIN regiao_corporal g ON g.codigo = d.regiao_codigo
       WHERE d.resposta_id = ANY($1::uuid[])`,
      [ids]
    )
  ]);

  const byId = new Map(responsesResult.rows.map((row) => [row.id, {
    id: row.id, submittedAt: row.submitted_at, day: row.dia, answers: {}, pains: []
  }]));
  for (const row of answersResult.rows) byId.get(row.resposta_id).answers[row.question_code] = row.answer_value;
  for (const row of painsResult.rows) byId.get(row.resposta_id).pains.push(row);
  return [...byId.values()];
}

async function softDeleteResponse(id) {
  const result = await db.query(
    `UPDATE resposta_questionario
     SET deleted_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id`,
    [id]
  );
  return result.rowCount > 0;
}

module.exports = {
  createResponse,
  findAllActiveResponses,
  findActiveResponseById,
  findAthleteHistory,
  softDeleteResponse
};
