// Escalas das perguntas no formato FHIR R4, com as extensões padrão de Questionnaire.item.
const MIN_VALUE_URL = 'http://hl7.org/fhir/StructureDefinition/minValue';
const MAX_VALUE_URL = 'http://hl7.org/fhir/StructureDefinition/maxValue';
const MAX_DECIMAL_PLACES_URL = 'http://hl7.org/fhir/StructureDefinition/maxDecimalPlaces';

// Casas decimais permitidas a partir do passo do campo (0.1 -> 1; sem passo -> 0).
function decimalPlaces(step) {
  if (!step) return 0;
  const [, fraction = ''] = String(step).split('.');
  return fraction.length;
}

// minValue/maxValue precisam ter o mesmo tipo de dado do item (integer ou decimal).
function scaleExtensions({ type, min, max, step }) {
  const valueKey = type === 'decimal' ? 'valueDecimal' : 'valueInteger';
  const extensions = [
    { url: MIN_VALUE_URL, [valueKey]: min },
    { url: MAX_VALUE_URL, [valueKey]: max }
  ];
  if (type === 'decimal' && step) {
    extensions.push({ url: MAX_DECIMAL_PLACES_URL, valueInteger: decimalPlaces(step) });
  }
  return extensions;
}

// Texto que documenta a escala de cada indicador no CodeSystem (concept.definition).
function scaleDefinition({ type, min, max, step }, unit) {
  if (type === 'decimal') {
    const places = decimalPlaces(step);
    const precision = places === 1 ? ', com até 1 casa decimal' : places > 1 ? `, com até ${places} casas decimais` : '';
    return `Valor informado pelo atleta, de ${min} a ${max} ${unit}${precision}.`;
  }
  return `Autoavaliação do atleta em escala inteira de ${min} a ${max}.`;
}

module.exports = {
  MIN_VALUE_URL,
  MAX_VALUE_URL,
  MAX_DECIMAL_PLACES_URL,
  decimalPlaces,
  scaleExtensions,
  scaleDefinition
};
