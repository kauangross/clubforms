function notFound(req, res) {
  res.status(404).render('pages/not-found', { title: 'Page not found' });
}

module.exports = notFound;
