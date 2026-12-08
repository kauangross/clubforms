const { validateSubmission, extractFormValues } = require('../validators/submission.validator');
const responseService = require('../services/response.service');
const { renderForm } = require('./page.controller');

function renderFormWithErrors(req, res, errors, overrides = {}) {
  return renderForm(res, {
    status: 422,
    values: { ...extractFormValues(req.body), ...overrides },
    errors: [...new Set(errors)]
  });
}

async function createSubmission(req, res, next) {
  try {
    const validation = validateSubmission(req.body);
    if (!validation.valid) {
      return await renderFormWithErrors(req, res, validation.errors);
    }

    try {
      await responseService.submitResponse(validation.data);
    } catch (error) {
      if (error.code === 'ATHLETE_NOT_FOUND') {
        return await renderFormWithErrors(req, res, [error.message], { athleteId: '' });
      }
      throw error;
    }

    return res.redirect('/?enviado=1');
  } catch (error) {
    return next(error);
  }
}

module.exports = { createSubmission };
