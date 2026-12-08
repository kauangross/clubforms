const MIN_VALUE_URL = 'http://hl7.org/fhir/StructureDefinition/minValue';
const MAX_VALUE_URL = 'http://hl7.org/fhir/StructureDefinition/maxValue';
const MAX_DECIMAL_PLACES_URL = 'http://hl7.org/fhir/StructureDefinition/maxDecimalPlaces';

function decimalPlaces(step) {
  if (!step) return 0;
  const [, fraction = ''] = String(step).split('.');
  return fraction.length;
}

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

function scaleDefinition({ type, min, max, step }, unit) {
  if (type === 'decimal') {
    const places = decimalPlaces(step);
    const precision = places === 1 ? ', with up to 1 decimal place' : places > 1 ? `, with up to ${places} decimal places` : '';
    return `Value reported by the athlete, from ${min} to ${max} ${unit}${precision}.`;
  }
  return `Athlete self-assessment on a whole-number scale from ${min} to ${max}.`;
}

module.exports = {
  MIN_VALUE_URL,
  MAX_VALUE_URL,
  MAX_DECIMAL_PLACES_URL,
  decimalPlaces,
  scaleExtensions,
  scaleDefinition
};
