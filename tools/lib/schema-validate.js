/**
 * Lightweight JSON Schema validator (draft-07 subset). Deliberately
 * dependency-free so `npm run verify` needs no other packages. Supports the
 * keywords used by `schemas/*.json` plus standard format checks used by
 * source responses (uri).
 */
import { readFileSync } from 'node:fs';

export function compile(schema, externalRefs) {
  const refs = externalRefs || collectRefs(schema);
  return (value, location = '$') => validate(schema, value, location, refs);
}

function err(path, message) {
  throw new Error(`${path}: ${message}`);
}

function validate(schema, value, location, refs) {
  if (schema && typeof schema === 'object' && schema.$ref) {
    const target = refs.get(schema.$ref);
    if (target) return validate(target, value, location, refs);
    err(location, `unresolved $ref ${schema.$ref}`);
    return;
  }

  if (schema === true || schema === undefined) return;
  if (schema === false) err(location, 'schema is false');

  if (Object.prototype.hasOwnProperty.call(schema, 'const')) {
    if (value !== schema.const) err(location, `expected ${JSON.stringify(schema.const)}, got ${JSON.stringify(value)}`);
  }

  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((type) => matchesType(type, value))) {
      err(location, `expected ${types.join(' or ')}, got ${value === null ? 'null' : typeof value}`);
    }
  }

  if (schema.enum && !schema.enum.includes(value)) {
    err(location, `expected one of ${JSON.stringify(schema.enum)}`);
  }

  if (schema.format && typeof value === 'string') {
    if (schema.format === 'uri') {
      const url = new URL(value, 'https://movie-source.invalid/');
      if (!/^https?:$/.test(url.protocol)) err(location, `expected http(s) URI, got ${value}`);
    }
  }

  if (schema.pattern && typeof value === 'string') {
    if (!new RegExp(schema.pattern).test(value)) err(location, `value ${JSON.stringify(value)} does not match ${schema.pattern}`);
  }

  if (typeof value === 'string') {
    if (schema.minLength != null && value.length < schema.minLength) err(location, `shorter than minLength ${schema.minLength}`);
    if (schema.maxLength != null && value.length > schema.maxLength) err(location, `longer than maxLength ${schema.maxLength}`);
  }

  if (typeof value === 'number') {
    if (schema.minimum != null && value < schema.minimum) err(location, `less than minimum ${schema.minimum}`);
    if (schema.maximum != null && value > schema.maximum) err(location, `greater than maximum ${schema.maximum}`);
    if (schema.exclusiveMinimum != null && value <= schema.exclusiveMinimum) err(location, `not greater than ${schema.exclusiveMinimum}`);
  }

  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    if (typeof value === 'object') {
      if (schema.required && schema.required.length) {
        for (const key of schema.required) {
          if (!(key in value)) err(`${location}.${key}`, 'required property is missing');
        }
      }
    }
    if (Array.isArray(value)) {
      if (schema.items) {
        if (schema.items && typeof schema.items === 'object') {
          value.forEach((item, index) => {
            if (Object.prototype.hasOwnProperty.call(schema.items, '$ref') && schema.items.$ref) {
              const target = refs.get(schema.items.$ref);
              if (target) validate(target, item, `${location}[${index}]`, refs);
              else err(location, `unresolved $ref ${schema.items.$ref}`);
            } else {
              validate(schema.items, item, `${location}[${index}]`, refs);
            }
          });
        }
      }
      if (schema.maxItems != null && value.length > schema.maxItems) err(location, `more than maxItems ${schema.maxItems}`);
    }
    return;
  }

  if (schema.required) {
    for (const key of schema.required) {
      if (!(key in value)) err(`${location}.${key}`, 'required property is missing');
    }
  }

  if (schema.properties) {
    for (const key of Object.keys(schema.properties)) {
      if (key in value) validate(schema.properties[key], value[key], `${location}.${key}`, refs);
    }
  }

  if (schema.additionalProperties === false && schema.properties) {
    for (const key of Object.keys(value)) {
      if (!(key in schema.properties)) err(`${location}.${key}`, 'additional property is not allowed; keys=' + Object.keys(schema.properties).slice(0, 8).join(','));
    }
  }
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
    for (const key of Object.keys(value)) {
      if (!schema.properties || !(key in schema.properties)) {
        validate(schema.additionalProperties, value[key], `${location}.${key}`, refs);
      }
    }
  }
}

function matchesType(type, value) {
  switch (type) {
    case 'string': return typeof value === 'string';
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'integer': return typeof value === 'number' && Number.isInteger(value);
    case 'boolean': return typeof value === 'boolean';
    case 'null': return value === null;
    case 'array': return Array.isArray(value);
    case 'object': return typeof value === 'object' && value !== null && !Array.isArray(value);
    case 'any': return true;
    default: return true;
  }
}

export function collectRefs(root, schemas = []) {
  const refs = new Map();
  const visit = (node, base) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.$id === 'string') refs.set(node.$id, node);
    Object.values(node).forEach((child) => visit(child, base));
  };
  visit(root); // register root ids first
  if (root && root.definitions) {
    Object.keys(root.definitions).forEach((key) => {
      refs.set('#/definitions/' + key, root.definitions[key]);
    });
  }
  return refs;
}

export function loadSchema(relative) {
  // schema-validate.js lives in tools/lib/, schemas live in schemas/.
  const raw = JSON.parse(readFileSync(new URL(`../../schemas/${relative}`, import.meta.url), 'utf8'));
  return raw;
}