const athleteRepository = require('../repositories/athlete.repository');
const responseRepository = require('../repositories/response.repository');
const analyticsService = require('../services/analytics.service');
const athleteHistory = require('../services/athlete-history.service');
const { PAIN_REGIONS } = require('../config/pain-regions');
const { QUESTIONS } = require('../config/questionnaire');
const { isUuid } = require('../validators/uuid.validator');

function formatDate(value) {
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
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

async function renderForm(res, { status = 200, values = EMPTY_FORM_VALUES, errors = [], submitted = false } = {}) {
  const athletes = await athleteRepository.findActiveAthletes();
  return res.status(status).render('pages/form', {
    title: 'Wellness form',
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
      title: 'Staff panel',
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
    return res.status(404).render('pages/not-found', { title: 'Response not found' });
  }
  try {
    const response = await responseRepository.findActiveResponseById(req.params.id);
    if (!response) return res.status(404).render('pages/not-found', { title: 'Response not found' });

    const answerRows = QUESTIONS.map((question) => ({
      question: question.text,
      value: response.answers[question.code],
      suffix: question.code === 'sleep_hours' ? 'hours' : ''
    }));

    const painRows = response.pains.map((pain) => ({
      name: pain.region_name,
      intensity: pain.intensidade,
      description: pain.descricao_outro,
      noPain: pain.regiao_codigo === 'NONE'
    }));

    res.render('pages/response-detail', {
      title: 'Response details',
      response,
      answerRows,
      painRows,
      formatDate
    });
  } catch (error) {
    next(error);
  }
}

async function showAthleteHistory(req, res, next) {
  if (!isUuid(req.params.id)) {
    return res.status(404).render('pages/not-found', { title: 'Athlete not found' });
  }
  try {
    const athlete = await athleteRepository.findAthleteById(req.params.id);
    if (!athlete) return res.status(404).render('pages/not-found', { title: 'Athlete not found' });

    const endDate = athleteHistory.localDate();
    const [responses, analysis] = await Promise.all([
      responseRepository.findAthleteHistory(athlete.id, { endDate, days: athleteHistory.HISTORY_DAYS }),
      analyticsService.analyzeAthlete(athlete.id, endDate)
    ]);

    res.render('pages/athlete-history', {
      title: `${athlete.nome} · History`,
      athlete,
      history: athleteHistory.buildHistory({ responses, endDate, analysis })
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { renderForm, showForm, showAdmin, showResponseDetails, showAthleteHistory };
