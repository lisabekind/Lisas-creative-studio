// Minimal JSON-Schema validation for the subset used by the studio schemas.
export function validate(value, schema, p = '$') {
  const errs = [];
  const type = schema.type;
  const is = {
    object: (v) => v && typeof v === 'object' && !Array.isArray(v),
    array: Array.isArray,
    string: (v) => typeof v === 'string',
    number: (v) => typeof v === 'number' && Number.isFinite(v),
    integer: (v) => Number.isInteger(v),
    boolean: (v) => typeof v === 'boolean',
  };
  if (type && !is[type](value)) return [`${p}: erwartet ${type}`];
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${p}: muss eines von ${schema.enum.join(', ')} sein`);
  if (type === 'object') {
    for (const k of schema.required || []) if (!(k in value)) errs.push(`${p}.${k}: fehlt`);
    for (const [k, v] of Object.entries(value)) {
      if (schema.properties?.[k]) errs.push(...validate(v, schema.properties[k], `${p}.${k}`));
      else if (schema.additionalProperties === false) errs.push(`${p}.${k}: nicht erlaubt`);
    }
  }
  if (type === 'array' && schema.items) value.forEach((v, i) => errs.push(...validate(v, schema.items, `${p}[${i}]`)));
  return errs.slice(0, 30);
}
