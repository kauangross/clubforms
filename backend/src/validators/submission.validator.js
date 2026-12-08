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
    errors.push('Select a valid player.');
  }

  const answers = {};
  for (const question of QUESTIONS) {
    const value = parseNumeric(body[question.code]);
    if (!Number.isFinite(value) || value < question.min || value > question.max) {
      errors.push(`${question.label} must be between ${question.min} and ${question.max}.`);
      continue;
    }
    if (question.type === 'integer' && !Number.isInteger(value)) {
      errors.push(`${question.label} must be a whole number.`);
      continue;
    }
    if (question.type === 'decimal' && Math.abs(value * 10 - Math.round(value * 10)) > 1e-8) {
      errors.push(`${question.label} must have at most one decimal place.`);
      continue;
    }
    answers[question.code] = value;
  }

  let selectedRegions = body.painRegions ?? [];
  if (!Array.isArray(selectedRegions)) selectedRegions = [selectedRegions];
  selectedRegions = [...new Set(selectedRegions.map((value) => String(value)))];

  if (selectedRegions.length === 0) {
    errors.push('Select a pain region or “0 – No pain”.');
  }

  const hasNoPain = selectedRegions.includes(NO_PAIN_CODE);
  if (hasNoPain && selectedRegions.length > 1) {
    errors.push('“0 – No pain” cannot be combined with other regions.');
  }

  const pains = [];
  if (hasNoPain) {
    pains.push({ regionCode: NO_PAIN_CODE, intensity: null, otherDescription: null });
  } else {
    for (const regionCode of selectedRegions) {
      if (regionCode !== OTHER_PAIN_CODE && !VALID_REGION_CODES.has(regionCode)) {
        errors.push('An invalid body region was selected.');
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
          ? 'the other region'
          : PAIN_REGIONS.find((region) => region.code === regionCode)?.name || regionCode;
        errors.push(
          `Give a pain grade between ${PAIN_QUESTION.intensityMin} and ${PAIN_QUESTION.intensityMax} for ${regionName}.`
        );
        continue;
      }

      const otherDescription = regionCode === OTHER_PAIN_CODE
        ? String(body.otherPainDescription || '').trim()
        : null;

      if (regionCode === OTHER_PAIN_CODE && !otherDescription) {
        errors.push('Describe the region selected in “Other”.');
        continue;
      }
      if (regionCode === OTHER_PAIN_CODE && otherDescription.length > PAIN_QUESTION.otherDescriptionMaxLength) {
        errors.push(`The description of the other region must have at most ${PAIN_QUESTION.otherDescriptionMaxLength} characters.`);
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

function extractFormValues(body = {}) {
  const answers = {};
  for (const question of QUESTIONS) {
    const value = firstText(body[question.code]);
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
