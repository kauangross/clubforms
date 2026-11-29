const responseRepository = require('../repositories/response.repository');
const { isUuid } = require('../validators/uuid.validator');

async function deleteResponse(req, res, next) {
  if (!isUuid(req.params.id)) {
    return res.status(404).render('pages/not-found', { title: 'Resposta não encontrada' });
  }
  try {
    const deleted = await responseRepository.softDeleteResponse(req.params.id);
    if (!deleted) {
      return res.status(404).render('pages/not-found', { title: 'Resposta não encontrada ou já excluída' });
    }
    return res.redirect('/admin?excluida=1');
  } catch (error) {
    next(error);
  }
}

module.exports = { deleteResponse };
