function errorHandler(error, req, res, next) {
  console.error(error);
  if (res.headersSent) return next(error);

  res.status(500).render('pages/error', {
    title: 'Internal error',
    message: process.env.NODE_ENV === 'production'
      ? 'The operation could not be completed.'
      : error.message
  });
}

module.exports = errorHandler;
