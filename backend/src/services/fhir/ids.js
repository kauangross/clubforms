const { createHash } = require('node:crypto');

const CLUBFORMS_FHIR_NAMESPACE = '9cf193a1-e2d3-4e5f-9a13-ed6c1e669c44';

function uuidV5(name, namespace = CLUBFORMS_FHIR_NAMESPACE) {
  const namespaceBytes = Buffer.from(namespace.replace(/-/g, ''), 'hex');
  if (namespaceBytes.length !== 16) throw new Error('Namespace UUID inválido.');

  const bytes = createHash('sha1').update(namespaceBytes).update(String(name), 'utf8').digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function derivedResourceId(responseId, ...parts) {
  return uuidV5(['QuestionnaireResponse', responseId, ...parts].join('/'));
}

module.exports = { CLUBFORMS_FHIR_NAMESPACE, uuidV5, derivedResourceId };
