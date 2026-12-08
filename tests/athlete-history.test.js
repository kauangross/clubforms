const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const app = require('../backend/src/app');
const athleteRepository = require('../backend/src/repositories/athlete.repository');
const responseRepository = require('../backend/src/repositories/response.repository');
const analyticsService = require('../backend/src/services/analytics.service');
const { buildHistory, weekStart, groupAlerts } = require('../backend/src/services/athlete-history.service');

const ATHLETE_ID = '2f1b4c2a-7c27-4b54-9c0b-3b8cc7a7fdb1';
const END_DATE = '2026-11-30';

function response(day, answers, pains, minute = 0) {
  return {
    id: `${day}-${minute}`,
    submittedAt: new Date(`${day}T10:${String(minute).padStart(2, '0')}:00Z`),
    day,
    answers: { recovery: 8, sleep_hours: 7.5, sleep_quality: 5, stress: 2, muscular_fatigue: 3, hydration: 3, ...answers },
    pains
  };
}

const NO_PAIN = [{ regiao_codigo: 'NONE', intensidade: null, descricao_outro: null, region_name: '0 – No pain' }];
const calf = (grade) => [{ regiao_codigo: '9', intensidade: grade, descricao_outro: null, region_name: 'Right Calf' }];

const RESPONSES = [
  response('2026-11-24', {}, NO_PAIN),
  response('2026-11-26', { recovery: 6 }, calf(3)),
  response('2026-11-27', { recovery: 5 }, calf(4)),
  response('2026-11-28', { recovery: 9 }, calf(2), 0),
  response('2026-11-28', { recovery: 4 }, calf(6), 30)
];

const ANALYSIS = {
  available: true,
  alerts: [
    { regra: 'Recurrence', regiao_codigo: '9', regiao: 'Right Calf', dia: '2026-11-28', detalhe: '3 of the last 7 answers' },
    { regra: 'Worsening', regiao_codigo: '9', regiao: 'Right Calf', dia: '2026-11-28', detalhe: '3 → 4 → 6' },
    { regra: 'Intensity', regiao_codigo: '4', regiao: 'Left Thigh Adductor', dia: '2026-11-20', detalhe: 'Grade 8' }
  ],
  dropWeeks: [{ semana: '2026-11-23', media: 5, referencia: 8 }]
};

test('gráficos usam o último envio de cada dia e a escala de cada pergunta', () => {
  const history = buildHistory({ responses: RESPONSES, endDate: END_DATE, analysis: ANALYSIS });
  assert.equal(history.answeredCount, 4);
  assert.deepEqual(history.period, { start: 'Nov 3', end: 'Nov 30', days: 28 });
  const recovery = history.charts.find((chart) => chart.code === 'recovery');
  assert.equal(recovery.points.length, 4);
  assert.equal(recovery.lastValue, '4');
  assert.equal(recovery.lastDay, 'Nov 28');
  assert.equal(recovery.points[0].dayLabel, 'Nov 24');
  const stress = history.charts.find((chart) => chart.code === 'stress');
  assert.equal(stress.max, 7);
  assert.ok(stress.points.every((point) => point.y >= stress.gridTop && point.y <= stress.gridBottom));
});

test('mapa de dor ignora "Sem dor" e mostra o grau de cada dia respondido', () => {
  const { painMap } = buildHistory({ responses: RESPONSES, endDate: END_DATE, analysis: ANALYSIS });
  assert.deepEqual(painMap.columns, ['Nov 24', 'Nov 26', 'Nov 27', 'Nov 28']);
  assert.equal(painMap.rows.length, 1);
  assert.deepEqual(painMap.rows[0].cells.map((cell) => cell && cell.grade), [null, 3, 4, 6]);
  assert.deepEqual(painMap.rows[0].cells.map((cell) => cell && cell.level), [null, 'low', 'medium', 'medium']);
});

test('recuperação semanal: média por semana e destaque da semana indicada pela análise', () => {
  const { weeks } = buildHistory({ responses: RESPONSES, endDate: END_DATE, analysis: ANALYSIS });
  assert.equal(weekStart('2026-11-30'), '2026-11-30');
  assert.equal(weekStart('2026-11-29'), '2026-11-23');
  const week = weeks.find((item) => item.label === 'Nov 23');
  assert.equal(week.mean, '5.8');
  assert.equal(week.drop, true);
  assert.match(week.note, /^Week of Nov 23: average 5\.0, below the athlete's usual level \(8\.0\)\.$/);
  assert.equal(weeks.find((item) => item.label === 'Nov 30').mean, null);
});

test('alertas agrupados por região, com o mais grave primeiro', () => {
  const groups = groupAlerts(ANALYSIS.alerts);
  assert.deepEqual(groups.map((group) => group.region), ['Left Thigh Adductor', 'Right Calf']);
  assert.deepEqual(groups[1].signals.map((signal) => signal.rule), ['Worsening', 'Recurrence']);
  assert.equal(groups[0].signals[0].strong, true);
});

test('análise em Python: lê o JSON do script e explica quando falha', async (t) => {
  const fakePython = path.join(os.tmpdir(), `clubforms-python-falso-${process.pid}.js`);
  fs.writeFileSync(fakePython, `#!${process.execPath}\nconst args = process.argv.slice(2);\n`
    + 'process.stdout.write(JSON.stringify({ alertas: [{ regra: "Intensity", atleta: args[2] }], semanas_em_queda: [] }));\n');
  fs.chmodSync(fakePython, 0o755);
  t.after(() => fs.rmSync(fakePython, { force: true }));

  const previous = process.env.PYTHON_BIN;
  t.after(() => { if (previous === undefined) delete process.env.PYTHON_BIN; else process.env.PYTHON_BIN = previous; });

  process.env.PYTHON_BIN = fakePython;
  const ok = await analyticsService.analyzeAthlete(ATHLETE_ID, END_DATE);
  assert.equal(ok.available, true);
  assert.deepEqual(ok.alerts, [{ regra: 'Intensity', atleta: ATHLETE_ID }]);

  process.env.PYTHON_BIN = path.join(os.tmpdir(), 'nao-existe', 'python');
  const missing = await analyticsService.analyzeAthlete(ATHLETE_ID, END_DATE);
  assert.equal(missing.available, false);
  assert.match(missing.message, /Python not found/);

  assert.match(
    analyticsService.explainFailure({ code: 3 }, 'Missing Python dependencies for the analysis (pandas). With the virtual environment active, run: pip install -r analytics/requirements.txt\n'),
    /pip install -r analytics\/requirements.txt/
  );
  assert.equal(
    analyticsService.explainFailure({ code: 1 }, 'Traceback (most recent call last):\n  File "x.py"\nValueError: erro de teste\n'),
    'ValueError: erro de teste'
  );
});

test.describe('rota GET /admin/atletas/:id', () => {
  let server;
  let baseUrl;

  test.before(async () => {
    await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });
  test.after(() => new Promise((resolve) => server.close(resolve)));

  test('mostra alertas, gráficos e mapa de dor do atleta', async (t) => {
    t.mock.method(athleteRepository, 'findAthleteById', async () => ({ id: ATHLETE_ID, nome: 'Test Athlete', ativo: true }));
    t.mock.method(responseRepository, 'findAthleteHistory', async () => RESPONSES);
    const analyze = t.mock.method(analyticsService, 'analyzeAthlete', async () => ANALYSIS);

    const page = await fetch(`${baseUrl}/admin/atletas/${ATHLETE_ID}`);
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.equal(analyze.mock.calls[0].arguments[0], ATHLETE_ID);
    assert.match(html, /<h1>Test Athlete<\/h1>/);
    assert.match(html, /Worsening<\/span><span class="signal-detail">3 → 4 → 6/);
    assert.equal((html.match(/<svg /g) || []).length, 6, 'um gráfico por pergunta');
    assert.match(html, /<th class="heatmap-region">Right Calf<\/th>/);
    assert.match(html, /Week of Nov 23/);
    assert.match(html, /<html lang="en">/);
  });

  test('sem Python, a página abre com os gráficos e um aviso no lugar dos alertas', async (t) => {
    t.mock.method(athleteRepository, 'findAthleteById', async () => ({ id: ATHLETE_ID, nome: 'Test Athlete', ativo: true }));
    t.mock.method(responseRepository, 'findAthleteHistory', async () => RESPONSES);
    t.mock.method(analyticsService, 'analyzeAthlete', async () => ({
      available: false, message: 'Python not found.', alerts: [], dropWeeks: []
    }));

    const html = await (await fetch(`${baseUrl}/admin/atletas/${ATHLETE_ID}`)).text();
    assert.match(html, /The alerts could not be calculated right now\. Python not found\./);
    assert.equal((html.match(/<svg /g) || []).length, 6);
  });

  test('id inválido ou atleta inexistente devolve 404', async (t) => {
    t.mock.method(athleteRepository, 'findAthleteById', async () => null);
    assert.equal((await fetch(`${baseUrl}/admin/atletas/nao-e-uuid`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/admin/atletas/${ATHLETE_ID}`)).status, 404);
  });
});
