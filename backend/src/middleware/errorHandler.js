function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  const body = {
    error: err.code || 'internal_error',
    message: err.message || 'Unexpected error',
  };
  if (err.data) body.details = err.data;
  if (status >= 500) {
    console.error('[error]', err);
  }
  res.status(status).json(body);
}

module.exports = errorHandler;
