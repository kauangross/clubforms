const { createHash } = require('node:crypto');

// Namespace fixo dos ids FHIR gerados pelo ClubForms.
// NÃO ALTERAR: mudar este valor muda todos os ids das exportações.
const CLUBFORMS_FHIR_NAMESPACE = '9cf193a1-e2d3-4e5f-9a13-ed6c1e669c44';

// UUID versão 5 (RFC 4122/9562): o mesmo nome + namespace sempre gera o mesmo UUID.
function uuidV5(name, namespace = CLUBFORMS_FHIR_NAMESPACE) {
  const namespaceBytes = Buffer.from(namespace.replace(/-/g, ''), 'hex');
  if (namespaceBytes.length !== 16) throw new Error('Namespace UUID inválido.');

  const bytes = createHash('sha1').update(namespaceBytes).update(String(name), 'utf8').digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // versão 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variante RFC 4122

  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Id estável de um recurso derivado de uma resposta: exportar a mesma resposta de novo
// gera os mesmos ids, e quem importar consegue reconhecer que é o mesmo recurso.
function derivedResourceId(responseId, ...parts) {
  return uuidV5(['QuestionnaireResponse', responseId, ...parts].join('/'));
}

module.exports = { CLUBFORMS_FHIR_NAMESPACE, uuidV5, derivedResourceId };
