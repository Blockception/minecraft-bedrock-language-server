import { MCAttributes, MCProject } from 'bc-minecraft-project';
import { Diagnostic } from 'vscode-languageserver';
import { getLanguageService, JSONSchema } from 'vscode-json-languageservice';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { getSchemaCodeName, isSchemaCode, toSchemaDiagnostic, withoutDisabled } from './codes';

/** Goes through the actual library, so an update that rewords its messages fails here */
async function validate(schema: JSONSchema, value: unknown): Promise<Diagnostic[]> {
  const service = getLanguageService({});
  const document = TextDocument.create('file:///test.json', 'json', 1, JSON.stringify(value));

  return (await service.doValidation(document, service.parseJSONDocument(document), {}, schema)) as Diagnostic[];
}

describe('getSchemaCodeName', () => {
  const cases: [name: string, schema: JSONSchema, value: unknown][] = [
    ['missing_property', { required: ['a'] }, {}],
    ['missing_property', { dependencies: { a: ['b'] } }, { a: 1 }],
    ['property_not_allowed', { additionalProperties: false }, { a: 1 }],
    ['property_not_allowed', { properties: { a: false } }, { a: 1 }],
    ['invalid_type', { type: 'string' }, 1],
    ['invalid_type', { type: ['string', 'boolean'] }, 1],
    ['invalid_value', { enum: ['a', 'b'] }, 'c'],
    ['invalid_value', { const: 'a' }, 'c'],
    ['invalid_value', { enum: ['a'], errorMessage: 'Pick a' }, 'c'],
    ['invalid_value', { anyOf: [{ enum: ['a'] }, { enum: ['b'] }] }, 'c'],
    ['number_range', { minimum: 1 }, 0],
    ['number_range', { maximum: 1 }, 2],
    ['number_range', { exclusiveMinimum: 1 }, 1],
    ['number_range', { exclusiveMaximum: 1 }, 1],
    ['multiple_of', { multipleOf: 2 }, 3],
    ['pattern_mismatch', { pattern: '^a$' }, 'b'],
    ['string_length', { minLength: 2 }, 'a'],
    ['string_length', { maxLength: 1 }, 'ab'],
    ['invalid_format', { format: 'color-hex' }, 'red'],
    ['invalid_format', { format: 'uri' }, 'a'],
    ['invalid_format', { format: 'date' }, 'a'],
    ['invalid_format', { format: 'ipv4' }, 'a'],
    ['item_count', { minItems: 1 }, []],
    ['item_count', { maxItems: 1 }, [1, 2]],
    ['item_count', { contains: { const: 1 } }, [2]],
    ['item_count', { prefixItems: [{}], items: false }, [1, 2]],
    ['duplicate_items', { uniqueItems: true }, [1, 1]],
    ['property_count', { minProperties: 1 }, {}],
    ['property_count', { maxProperties: 0 }, { a: 1 }],
    ['not_allowed', { not: { type: 'number' } }, 1],
    ['multiple_matches', { oneOf: [{ type: 'number' }, { minimum: 0 }] }, 1],
    ['format_version', { not: {}, errorMessage: '`a` requires format version 1.21.40 or later.' }, 1],
    ['deprecated', { deprecationMessage: 'Use format version 2' }, 1],
    ['unknown', { not: {}, errorMessage: 'Something else' }, 1],
  ];

  test.each(cases)('%s: %j', async (name, schema, value) => {
    const items = await validate(schema, value);

    expect(items.map(getSchemaCodeName)).toEqual([name]);
  });
});

test('toSchemaDiagnostic links to the section of the code', async () => {
  const [item] = await validate({ required: ['a'] }, {});

  expect(toSchemaDiagnostic(item)).toMatchObject({
    code: 'json.schema.missing_property',
    source: 'mc',
    codeDescription: { href: expect.stringMatching(/\/json\/schema\.md#missing_property$/) },
  });
});

test('isSchemaCode', () => {
  expect(isSchemaCode('json.schema')).toBe(true);
  expect(isSchemaCode('json.schema.missing_property')).toBe(true);
  expect(isSchemaCode('json.schemas')).toBe(false);
  expect(isSchemaCode('json.invalid')).toBe(false);
  expect(isSchemaCode(1)).toBe(false);
  expect(isSchemaCode(undefined)).toBe(false);
});

describe('withoutDisabled', () => {
  const at = (line: number, name: string): Diagnostic => ({
    code: `json.schema.${name}`,
    message: '',
    range: { start: { line, character: 0 }, end: { line, character: 1 } },
  });
  const items = [at(1, 'invalid_type'), at(1, 'missing_property'), at(3, 'invalid_type')];

  const run = (text: string, attributes = '') => {
    const project = { ...MCProject.createEmpty(), attributes: MCAttributes.parse(attributes) };

    return withoutDisabled(items, TextDocument.create('file:///a.json', 'json', 1, text), project);
  };

  test('keeps everything by default', () => {
    expect(run('{}')).toEqual(items);
  });

  test.each([
    ['json.schema', []],
    ['json.schema.invalid_type', [items[1]]],
    ['json.invalid', items],
  ])('%s for the project or file', (code, expected) => {
    expect(run('{}', `diagnostic.disable.${code}=true`)).toEqual(expected);
    expect(run(`// mc-disable ${code}\n{}`)).toEqual(expected);
  });

  test.each([
    ['json.schema', [items[2]]],
    ['json.schema.invalid_type', [items[1], items[2]]],
  ])('%s for the next line', (code, expected) => {
    expect(run(`// mc-disable-next-line ${code}\n{}`)).toEqual(expected);
  });
});
