const responseRepository = require('../repositories/response.repository');
const { isUuid } = require('../validators/uuid.validator');

async function deleteResponse(req, res, next) {
  if (!isUuid(req.params.id)) {
    return res.status(404).render('pages/not-found', { title: 'Response not found' });
  }
  try {
    const deleted = await responseRepository.softDeleteResponse(req.params.id);
    if (!deleted) {
      return res.status(404).render('pages/not-found', { title: 'Response not found or already deleted' });
    }
    return res.redirect('/admin?excluida=1');
  } catch (error) {
    next(error);
  }
}

module.exports = { deleteResponse };
