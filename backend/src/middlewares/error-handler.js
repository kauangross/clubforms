function errorHandler(error, req, res, next) {
  console.error(error);
  if (res.headersSent) return next(error);

  res.status(500).render('pages/error', {
    title: 'Erro interno',
    message: process.env.NODE_ENV === 'production'
      ? 'Não foi possível concluir a operação.'
      : error.message
  });
}

module.exports = errorHandler;
