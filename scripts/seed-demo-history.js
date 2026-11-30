// Histórico fictício para demonstrar a página de histórico do atleta e os alertas de dor.
//
// Cria respostas das últimas 4 semanas, até ontem, para os atletas de demonstração,
// com um cenário montado para cada regra de dor. Rodar de novo substitui só as
// respostas criadas por este script; as enviadas pelo formulário não são alteradas.
// Somente para ambiente local de demonstração.
require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('../backend/src/config/database');
const { QUESTIONS, QUESTIONNAIRE_VERSION } = require('../backend/src/config/questionnaire');
const { uuidV5 } = require('../backend/src/services/fhir/ids');

const TIME_ZONE = 'America/Sao_Paulo';
const HISTORY_DAYS = 28;
// Dias olhados para trás ao apagar o histórico de execuções anteriores.
const CLEANUP_DAYS = 120;
// Namespace dos ids das respostas criadas aqui (ids determinísticos por atleta e dia).
const DEMO_HISTORY_NAMESPACE = '5d0c3a52-8f4e-4b1a-9c7d-2e6f8a1b3c90';
const SEEDS = ['001_body_regions.sql', '002_demo_athletes.sql'];

// Dores por resposta, contadas a partir do fim: 1 = última resposta antes de hoje.
// Cada dor: [código da região, grau] ou ['OTHER', grau, descrição].
const SCENARIOS = [
  {
    name: 'Atleta Demonstração 01',
    story: 'panturrilha direita em 5 respostas seguidas e piorando; recuperação em queda',
    base: { recovery: 8, sleep_hours: 7.5, sleep_quality: 5, stress: 2, muscular_fatigue: 3, hydration: 3 },
    lowRecoveryLast: 6,
    pains: { 5: [['9', 2]], 4: [['9', 2]], 3: [['9', 3]], 2: [['9', 4]], 1: [['9', 6]] }
  },
  {
    name: 'Atleta Demonstração 02',
    story: 'lombar que vai e volta (recorrência) e um grau 8 no adutor esquerdo (intensidade)',
    base: { recovery: 7, sleep_hours: 7, sleep_quality: 5, stress: 3, muscular_fatigue: 3, hydration: 3 },
    pains: { 7: [['F', 3]], 5: [['F', 4]], 3: [['4', 8]], 2: [['F', 3]] }
  },
  {
    name: 'Atleta Demonstração 03',
    story: 'duas regiões novas em respostas seguidas (espalhamento)',
    base: { recovery: 8, sleep_hours: 8, sleep_quality: 6, stress: 2, muscular_fatigue: 2, hydration: 2 },
    pains: { 18: [['D', 2]], 2: [['N', 3]], 1: [['P', 4]] }
  },
  {
    name: 'Atleta Demonstração 04',
    story: 'dores leves e isoladas, sem alerta',
    base: { recovery: 7, sleep_hours: 7, sleep_quality: 5, stress: 3, muscular_fatigue: 3, hydration: 4 },
    pains: { 9: [['7', 2]], 6: [['OTHER', 2, 'Pescoço lateral']] }
  },
  {
    name: 'Atleta Demonstração 05',
    story: 'sem dor no período (use na demonstração ao vivo)',
    base: { recovery: 9, sleep_hours: 8, sleep_quality: 6, stress: 1, muscular_fatigue: 2, hydration: 2 },
    pains: {}
  }
];

function todayInClubTimeZone() {
  // en-CA formata como AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isSunday(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay() === 0;
}

// Gerador pseudoaleatório com semente: o mesmo cenário gera sempre os mesmos valores.
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wellnessAnswers(scenario, random, fromEnd) {
  const answers = {};
  for (const question of QUESTIONS) {
    const step = question.type === 'decimal' ? 0.5 : 1;
    let value = scenario.base[question.code] + (Math.floor(random() * 3) - 1) * step;
    if (question.code === 'recovery' && fromEnd <= (scenario.lowRecoveryLast || 0)) {
      value = 4 + Math.floor(random() * 2);
    }
    answers[question.code] = Math.min(question.max, Math.max(question.min, value));
  }
  return answers;
}

function responseId(athleteId, isoDate) {
  return uuidV5(`clubforms-demo-history/${athleteId}/${isoDate}`, DEMO_HISTORY_NAMESPACE);
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Este script cria dados fictícios e não roda com NODE_ENV=production.');
    process.exitCode = 1;
    await pool.end();
    return;
  }

  let client;
  try {
    client = await pool.connect();
  } catch (error) {
    console.error('Não foi possível conectar ao PostgreSQL:', error.message);
    console.error('Confira DATABASE_URL e DB_SSL no .env e se o banco está no ar.');
    process.exitCode = 1;
    await pool.end();
    return;
  }

  try {
    await client.query('BEGIN');

    // Catálogo de regiões e atletas fictícios (os dois seeds são idempotentes).
    for (const filename of SEEDS) {
      await client.query(await fs.readFile(path.join(__dirname, '..', 'database', 'seeds', filename), 'utf8'));
    }
    const names = SCENARIOS.map((scenario) => scenario.name);
    const found = await client.query('SELECT id, nome FROM atleta WHERE ativo AND nome = ANY($1)', [names]);
    const athleteIds = new Map(found.rows.map((row) => [row.nome, row.id]));
    const missing = names.filter((name) => !athleteIds.has(name));
    if (missing.length) throw new Error(`Atletas de demonstração não encontrados: ${missing.join(', ')}`);

    // Remove o histórico criado em execuções anteriores (somente ids deste script).
    const today = todayInClubTimeZone();
    const candidates = [];
    for (const athleteId of athleteIds.values()) {
      for (let offset = 0; offset <= CLEANUP_DAYS; offset += 1) {
        candidates.push(responseId(athleteId, addDays(today, -offset)));
      }
    }
    await client.query('DELETE FROM resposta_dor WHERE resposta_id = ANY($1::uuid[])', [candidates]);
    await client.query('DELETE FROM resposta_pergunta WHERE resposta_id = ANY($1::uuid[])', [candidates]);
    const removed = await client.query('DELETE FROM resposta_questionario WHERE id = ANY($1::uuid[])', [candidates]);

    // Dias respondidos: as últimas 4 semanas até ontem, sem os domingos.
    const answeredDays = [];
    for (let offset = HISTORY_DAYS; offset >= 1; offset -= 1) {
      const day = addDays(today, -offset);
      if (!isSunday(day)) answeredDays.push(day);
    }

    let created = 0;
    for (const [index, scenario] of SCENARIOS.entries()) {
      const athleteId = athleteIds.get(scenario.name);
      const random = seededRandom(index + 1);
      for (const [position, day] of answeredDays.entries()) {
        const fromEnd = answeredDays.length - position;
        const id = responseId(athleteId, day);
        await client.query(
          `INSERT INTO resposta_questionario (id, atleta_id, questionnaire_version, submitted_at)
           VALUES ($1, $2, $3, ($4::date + time '07:30') AT TIME ZONE '${TIME_ZONE}')`,
          [id, athleteId, QUESTIONNAIRE_VERSION, day]
        );
        for (const [code, value] of Object.entries(wellnessAnswers(scenario, random, fromEnd))) {
          await client.query(
            'INSERT INTO resposta_pergunta (resposta_id, question_code, answer_value) VALUES ($1, $2, $3::jsonb)',
            [id, code, JSON.stringify(value)]
          );
        }
        const pains = scenario.pains[fromEnd] || [['NONE', null]];
        for (const [code, intensity, description = null] of pains) {
          await client.query(
            'INSERT INTO resposta_dor (resposta_id, regiao_codigo, intensidade, descricao_outro) VALUES ($1, $2, $3, $4)',
            [id, code, intensity, description]
          );
        }
        created += 1;
      }
    }

    await client.query('COMMIT');
    console.log(`Histórico de demonstração: ${created} respostas criadas (${removed.rowCount} da execução anterior substituídas).`);
    console.log(`Período: ${answeredDays[0]} a ${answeredDays[answeredDays.length - 1]}, sem domingos.`);
    for (const scenario of SCENARIOS) console.log(`- ${scenario.name}: ${scenario.story}`);
    console.log('Abra o Painel do staff e clique no nome de um atleta para ver o histórico.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Falha ao criar o histórico de demonstração:', error.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
