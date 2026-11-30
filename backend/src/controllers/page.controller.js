const athleteRepository = require('../repositories/athlete.repository');
const responseRepository = require('../repositories/response.repository');
const analyticsService = require('../services/analytics.service');
const athleteHistory = require('../services/athlete-history.service');
const { PAIN_REGIONS } = require('../config/pain-regions');
const { QUESTIONS } = require('../config/questionnaire');
const { isUuid } = require('../validators/uuid.validator');

function formatDate(value) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo'
  }).format(new Date(value));
}

const EMPTY_FORM_VALUES = Object.freeze({
  athleteId: '',
  answers: {},
  painRegions: [],
  painIntensities: {},
  otherPainDescription: ''
});

// Renderiza o formulário. Usado no GET / e também pelo envio recusado, que passa
// os valores já preenchidos e os erros encontrados.
async function renderForm(res, { status = 200, values = EMPTY_FORM_VALUES, errors = [], submitted = false } = {}) {
  const athletes = await athleteRepository.findActiveAthletes();
  return res.status(status).render('pages/form', {
    title: 'Formulário de bem-estar',
    athletes,
    painRegions: PAIN_REGIONS,
    questions: QUESTIONS,
    submitted,
    errorMessages: errors,
    values
  });
}

async function showForm(req, res, next) {
  try {
    await renderForm(res, { submitted: req.query.enviado === '1' });
  } catch (error) {
    next(error);
  }
}

async function showAdmin(req, res, next) {
  try {
    const responses = await responseRepository.findAllActiveResponses();
    res.render('pages/admin', {
      title: 'Painel do staff',
      responses,
      formatDate,
      deleted: req.query.excluida === '1'
    });
  } catch (error) {
    next(error);
  }
}

async function showResponseDetails(req, res, next) {
  if (!isUuid(req.params.id)) {
    return res.status(404).render('pages/not-found', { title: 'Resposta não encontrada' });
  }
  try {
    const response = await responseRepository.findActiveResponseById(req.params.id);
    if (!response) return res.status(404).render('pages/not-found', { title: 'Resposta não encontrada' });

    const answerRows = QUESTIONS.map((question) => ({
      question: question.text,
      value: response.answers[question.code],
      suffix: question.code === 'sleep_hours' ? 'horas' : ''
    }));

    const painRows = response.pains.map((pain) => ({
      name: pain.region_name,
      intensity: pain.intensidade,
      description: pain.descricao_outro,
      noPain: pain.regiao_codigo === 'NONE'
    }));

    res.render('pages/response-detail', {
      title: 'Detalhes da resposta',
      response,
      answerRows,
      painRows,
      formatDate
    });
  } catch (error) {
    next(error);
  }
}

// Histórico do atleta: gráficos das respostas das últimas 4 semanas e alertas de dor.
async function showAthleteHistory(req, res, next) {
  if (!isUuid(req.params.id)) {
    return res.status(404).render('pages/not-found', { title: 'Atleta não encontrado' });
  }
  try {
    const athlete = await athleteRepository.findAthleteById(req.params.id);
    if (!athlete) return res.status(404).render('pages/not-found', { title: 'Atleta não encontrado' });

    const endDate = athleteHistory.localDate();
    const [responses, analysis] = await Promise.all([
      responseRepository.findAthleteHistory(athlete.id, { endDate, days: athleteHistory.HISTORY_DAYS }),
      analyticsService.analyzeAthlete(athlete.id, endDate)
    ]);

    res.render('pages/athlete-history', {
      title: `Histórico de ${athlete.nome}`,
      athlete,
      history: athleteHistory.buildHistory({ responses, endDate, analysis })
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { renderForm, showForm, showAdmin, showResponseDetails, showAthleteHistory };
