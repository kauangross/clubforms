const { validateSubmission, extractFormValues } = require('../validators/submission.validator');
const responseService = require('../services/response.service');
const { renderForm } = require('./page.controller');

// Quando o envio é recusado, o formulário é devolvido (HTTP 422) com tudo o que o
// jogador preencheu e com a lista completa de erros, em vez de redirecionar para
// uma página vazia.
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
