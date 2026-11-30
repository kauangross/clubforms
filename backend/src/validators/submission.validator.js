const { QUESTIONS, PAIN_QUESTION } = require('../config/questionnaire');
const { PAIN_REGIONS, NO_PAIN_CODE, OTHER_PAIN_CODE } = require('../config/pain-regions');
const { isUuid } = require('./uuid.validator');
const VALID_REGION_CODES = new Set(PAIN_REGIONS.map((region) => region.code));

function parseNumeric(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || value.trim() === '') return Number.NaN;
  return Number(value.replace(',', '.'));
}

function validateSubmission(body) {
  const errors = [];
  const athleteId = String(body.athleteId || '').trim();
  if (!isUuid(athleteId)) {
    errors.push('Selecione um jogador válido.');
  }

  const answers = {};
  for (const question of QUESTIONS) {
    const value = parseNumeric(body[question.code]);
    if (!Number.isFinite(value) || value < question.min || value > question.max) {
      errors.push(`${question.text} deve estar entre ${question.min} e ${question.max}.`);
      continue;
    }
    if (question.type === 'integer' && !Number.isInteger(value)) {
      errors.push(`${question.text} deve ser um número inteiro.`);
      continue;
    }
    if (question.type === 'decimal' && Math.abs(value * 10 - Math.round(value * 10)) > 1e-8) {
      errors.push(`${question.text} deve ter no máximo uma casa decimal.`);
      continue;
    }
    answers[question.code] = value;
  }

  let selectedRegions = body.painRegions ?? [];
  if (!Array.isArray(selectedRegions)) selectedRegions = [selectedRegions];
  selectedRegions = [...new Set(selectedRegions.map((value) => String(value)))];

  if (selectedRegions.length === 0) {
    errors.push('Selecione uma região de dor ou a opção “0 – Sem dor”.');
  }

  const hasNoPain = selectedRegions.includes(NO_PAIN_CODE);
  if (hasNoPain && selectedRegions.length > 1) {
    errors.push('A opção “0 – Sem dor” não pode ser combinada com outras regiões.');
  }

  const pains = [];
  if (hasNoPain) {
    pains.push({ regionCode: NO_PAIN_CODE, intensity: null, otherDescription: null });
  } else {
    for (const regionCode of selectedRegions) {
      if (regionCode !== OTHER_PAIN_CODE && !VALID_REGION_CODES.has(regionCode)) {
        errors.push('Foi selecionada uma região corporal inválida.');
        continue;
      }

      const rawIntensity = body[`painIntensity_${regionCode}`];
      const intensity = parseNumeric(rawIntensity);
      if (
        !Number.isInteger(intensity)
        || intensity < PAIN_QUESTION.intensityMin
        || intensity > PAIN_QUESTION.intensityMax
      ) {
        const regionName = regionCode === OTHER_PAIN_CODE
          ? 'Outra região'
          : PAIN_REGIONS.find((region) => region.code === regionCode)?.name || regionCode;
        errors.push(
          `Informe a intensidade da dor de ${regionName} entre ${PAIN_QUESTION.intensityMin} e ${PAIN_QUESTION.intensityMax}.`
        );
        continue;
      }

      const otherDescription = regionCode === OTHER_PAIN_CODE
        ? String(body.otherPainDescription || '').trim()
        : null;

      if (regionCode === OTHER_PAIN_CODE && !otherDescription) {
        errors.push('Descreva a região selecionada em “Outro”.');
        continue;
      }
      if (regionCode === OTHER_PAIN_CODE && otherDescription.length > PAIN_QUESTION.otherDescriptionMaxLength) {
        errors.push(`A descrição da outra região deve ter no máximo ${PAIN_QUESTION.otherDescriptionMaxLength} caracteres.`);
        continue;
      }

      pains.push({ regionCode, intensity, otherDescription });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    data: { athleteId, answers, pains }
  };
}

function firstText(value) {
  const single = Array.isArray(value) ? value[0] : value;
  if (typeof single === 'number') return String(single);
  return typeof single === 'string' ? single.trim() : '';
}

// Extrai do corpo enviado os valores digitados pelo jogador, em formato seguro para
// repreencher o formulário quando a validação falha. Não valida nada.
function extractFormValues(body = {}) {
  const answers = {};
  for (const question of QUESTIONS) {
    const value = firstText(body[question.code]);
    // input type="number" só aceita ponto como separador decimal.
    answers[question.code] = question.type === 'decimal' ? value.replace(',', '.') : value;
  }

  let painRegions = body.painRegions ?? [];
  if (!Array.isArray(painRegions)) painRegions = [painRegions];
  painRegions = [...new Set(painRegions.filter((value) => typeof value === 'string'))];

  const painIntensities = {};
  for (const regionCode of painRegions) {
    painIntensities[regionCode] = firstText(body[`painIntensity_${regionCode}`]);
  }

  return {
    athleteId: firstText(body.athleteId),
    answers,
    painRegions,
    painIntensities,
    otherPainDescription: firstText(body.otherPainDescription)
  };
}

module.exports = { validateSubmission, parseNumeric, extractFormValues };
