function success(res, data, statusCode = 200) {
  return res.status(statusCode).json(data);
}

function error(res, errorCode, message, statusCode = 400, details = null) {
  const body = { error: errorCode, message };
  if (details) body.details = details;
  return res.status(statusCode).json(body);
}

module.exports = { success, error };
