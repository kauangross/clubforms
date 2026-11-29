const responseRepository = require('../repositories/response.repository');

async function submitResponse(data) {
  return responseRepository.createResponse(data);
}

module.exports = { submitResponse };
