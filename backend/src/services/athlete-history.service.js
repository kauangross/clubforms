// Monta os dados da página de histórico do atleta: gráficos das respostas, mapa de calor
// da dor e recuperação semanal (calculados aqui, direto das respostas), mais os alertas
// e as semanas em queda, que vêm da análise em Python (analytics.service.js).
const { QUESTIONS } = require('../config/questionnaire');
const { PAIN_REGIONS, NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../config/pain-regions');

const HISTORY_DAYS = 28;
const CLUB_TIME_ZONE = 'America/Sao_Paulo';

const CHART_LABELS = {
  recovery: 'Recuperação',
  sleep_hours: 'Horas de sono',
  sleep_quality: 'Qualidade do sono',
  stress: 'Estresse',
  muscular_fatigue: 'Fadiga muscular',
  hydration: 'Hidratação'
};

// Mesma ordem de gravidade da análise em Python: a mais grave primeiro.
const RULE_ORDER = ['Intensidade', 'Piora', 'Persistência', 'Espalhamento', 'Recorrência'];
const STRONG_RULE = 'Intensidade';
const SPREAD_RULE = 'Espalhamento';

// Tamanho dos gráficos de linha (coordenadas do viewBox do SVG).
const CHART = { width: 320, height: 120, left: 30, right: 10, top: 10, bottom: 24 };
const BAR_MAX_HEIGHT = 120;
const RECOVERY_MAX = QUESTIONS.find((question) => question.code === 'recovery')?.max ?? 10;

const regionOrder = new Map(PAIN_REGIONS.map((region, index) => [region.code, index]));

function localDate(date = new Date()) {
  // en-CA formata como AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CLUB_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(date);
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekStart(isoDate) {
  const weekday = new Date(`${isoDate}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return addDays(isoDate, weekday === 0 ? -6 : 1 - weekday);
}

function shortDate(isoDate) {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;
}

function formatNumber(value, decimals = 1) {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(decimals).replace('.', ',');
}

// Médias sempre com uma casa decimal (7,0 e não 7), para comparar semanas e gráficos.
function formatMean(value) {
  return value.toFixed(1).replace('.', ',');
}

function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

// Último envio de cada dia (o atleta pode responder mais de uma vez no mesmo dia).
function lastResponsePerDay(responses) {
  const byDay = new Map();
  for (const response of responses) byDay.set(response.day, response);
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function buildIndicatorCharts(days, answered) {
  const plotWidth = CHART.width - CHART.left - CHART.right;
  const plotHeight = CHART.height - CHART.top - CHART.bottom;
  const dayIndex = new Map(days.map((day, index) => [day, index]));
  const x = (day) => round(CHART.left + (dayIndex.get(day) / Math.max(days.length - 1, 1)) * plotWidth, 1);

  return QUESTIONS.map((question) => {
    const y = (value) => round(CHART.top + (1 - (value - question.min) / (question.max - question.min)) * plotHeight, 1);
    const points = answered
      .map(([day, response]) => ({ day, value: Number(response.answers[question.code]) }))
      .filter((point) => Number.isFinite(point.value))
      .map((point) => ({ ...point, x: x(point.day), y: y(point.value), label: formatNumber(point.value) }));
    const last = points[points.length - 1];
    const average = points.length ? points.reduce((sum, point) => sum + point.value, 0) / points.length : null;
    return {
      code: question.code,
      label: CHART_LABELS[question.code] || question.text,
      min: question.min,
      max: question.max,
      unit: question.code === 'sleep_hours' ? 'h' : '',
      points,
      polyline: points.map((point) => `${point.x},${point.y}`).join(' '),
      lastValue: last ? last.label : null,
      lastDay: last ? shortDate(last.day) : null,
      average: average === null ? null : formatMean(average),
      gridTop: CHART.top,
      gridBottom: CHART.top + plotHeight,
      gridLeft: CHART.left,
      gridRight: CHART.width - CHART.right,
      firstDayLabel: shortDate(days[0]),
      lastDayLabel: shortDate(days[days.length - 1])
    };
  });
}

function painLevel(grade) {
  if (grade >= 7) return 'high';
  if (grade >= 4) return 'medium';
  return 'low';
}

function buildPainMap(answered) {
  const columns = answered.map(([day]) => day);
  const rows = new Map();
  answered.forEach(([, response], column) => {
    for (const pain of response.pains) {
      if (pain.regiao_codigo === NO_PAIN_CODE) continue;
      if (!rows.has(pain.regiao_codigo)) {
        rows.set(pain.regiao_codigo, {
          code: pain.regiao_codigo,
          name: pain.regiao_codigo === OTHER_PAIN_CODE ? 'Outro' : pain.region_name,
          cells: columns.map(() => null)
        });
      }
      const grade = Number(pain.intensidade);
      rows.get(pain.regiao_codigo).cells[column] = {
        grade,
        level: painLevel(grade),
        note: pain.descricao_outro || ''
      };
    }
  });
  const order = (code) => (code === OTHER_PAIN_CODE ? Number.MAX_SAFE_INTEGER : regionOrder.get(code) ?? Number.MAX_SAFE_INTEGER - 1);
  return {
    columns: columns.map(shortDate),
    rows: [...rows.values()].sort((a, b) => order(a.code) - order(b.code))
  };
}

function buildRecoveryWeeks(startDate, endDate, answered, dropWeeks) {
  const drops = new Map((dropWeeks || []).map((week) => [week.semana, week]));
  const weeks = [];
  for (let start = weekStart(startDate); start <= endDate; start = addDays(start, 7)) {
    const end = addDays(start, 6);
    const values = answered
      .filter(([day]) => day >= start && day <= end)
      .map(([, response]) => Number(response.answers.recovery))
      .filter(Number.isFinite);
    const mean = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    const drop = drops.get(start);
    weeks.push({
      label: shortDate(start),
      count: values.length,
      mean: mean === null ? null : formatMean(mean),
      height: mean === null ? 0 : Math.round((mean / RECOVERY_MAX) * BAR_MAX_HEIGHT),
      drop: Boolean(drop && values.length),
      note: drop && values.length
        ? `Semana de ${shortDate(start)}: média ${formatMean(drop.media)}, abaixo do normal do atleta (${formatMean(drop.referencia)}).`
        : null
    });
  }
  return weeks;
}

// Uma linha por região, juntando as regras que dispararam para ela; espalhamento fica à parte.
function groupAlerts(alerts) {
  const groups = new Map();
  for (const alert of alerts || []) {
    const key = alert.regra === SPREAD_RULE ? SPREAD_RULE : alert.regiao_codigo;
    if (!groups.has(key)) groups.set(key, { region: alert.regiao, signals: [], lastDay: alert.dia });
    const group = groups.get(key);
    group.signals.push({ rule: alert.regra, detail: alert.detalhe, strong: alert.regra === STRONG_RULE });
    if (alert.dia > group.lastDay) group.lastDay = alert.dia;
  }
  const rank = (rule) => RULE_ORDER.indexOf(rule);
  return [...groups.values()]
    .map((group) => ({
      ...group,
      signals: group.signals.sort((a, b) => rank(a.rule) - rank(b.rule)),
      severity: Math.min(...group.signals.map((signal) => rank(signal.rule)))
    }))
    .sort((a, b) => a.severity - b.severity || b.lastDay.localeCompare(a.lastDay))
    .map((group) => ({ ...group, lastDay: shortDate(group.lastDay) }));
}

function buildHistory({ responses, endDate, analysis, days = HISTORY_DAYS }) {
  const startDate = addDays(endDate, -(days - 1));
  const calendar = Array.from({ length: days }, (_, index) => addDays(startDate, index));
  const answered = lastResponsePerDay(responses).filter(([day]) => day >= startDate && day <= endDate);
  const safeAnalysis = analysis || { available: false, message: 'Análise não executada.', alerts: [], dropWeeks: [] };

  return {
    period: { start: shortDate(startDate), end: shortDate(endDate), days },
    answeredCount: answered.length,
    charts: buildIndicatorCharts(calendar, answered),
    painMap: buildPainMap(answered),
    weeks: buildRecoveryWeeks(startDate, endDate, answered, safeAnalysis.dropWeeks),
    analysis: {
      available: safeAnalysis.available,
      message: safeAnalysis.message || null,
      alertGroups: groupAlerts(safeAnalysis.alerts)
    }
  };
}

module.exports = { HISTORY_DAYS, buildHistory, localDate, addDays, weekStart, groupAlerts };
