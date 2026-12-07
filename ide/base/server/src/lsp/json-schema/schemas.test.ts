import { MCProject } from 'bc-minecraft-project';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { JsonSchemas } from './schemas';
import { isSchemaDiagnosticsEnabled, isSchemaEnabled } from './settings';

const schema = {
  type: 'object',
  properties: { format_version: { type: 'string', description: 'The format version' } },
  required: ['format_version'],
};

describe('JsonSchemas', () => {
  let folder: string;
  let schemas: JsonSchemas;

  beforeAll(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'bc-schemas-'));
    writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(schema));
    writeFileSync(
      path.join(folder, 'vscode-settings.json'),
      JSON.stringify({
        'json.schemas': [
          {
            fileMatch: 'manifest.{json,templ}',
            url: 'https://raw.githubusercontent.com/Blockception/Minecraft-bedrock-json-schemas/main/manifest.json',
          },
        ],
      }),
    );
    schemas = JsonSchemas.load(folder);
  });

  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  const document = (text: string, name = 'manifest.json') =>
    TextDocument.create(`file:///workspace/pack/${name}`, 'jsonc', 1, text);

  test('reports schema violations', async () => {
    const items = await schemas.validate(document('{ "format_version": 1 }'));

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ code: expect.stringMatching(/^json\.schema\./), source: 'mc' });
  });

  test('uses the local copy of an online $schema', async () => {
    const online = 'https://raw.githubusercontent.com/Blockception/Minecraft-bedrock-json-schemas/main/manifest.json';
    const items = await schemas.validate(document(`{ "$schema": "${online}" }`, 'other.json'));

    expect(items.map((item) => item.message)).toEqual(['Missing property "format_version".']);
  });

  test('leaves syntax errors and comments alone', async () => {
    const items = await schemas.validate(document('// note\n{ "format_version": "1", }}'));

    expect(items).toEqual([]);
  });

  test('provides completion and hover', async () => {
    const completion = await schemas.complete(document('{  }'), { line: 0, character: 2 });
    expect(completion?.items.map((item) => item.label)).toContain('format_version');

    const hover = await schemas.hover(document('{ "format_version": "1" }'), { line: 0, character: 5 });
    expect(JSON.stringify(hover?.contents)).toContain('The format version');
  });
});

describe('isSchemaEnabled', () => {
  const json = 'file:///workspace/pack/entities/foo.json';
  const templ = 'file:///workspace/pack/entities/foo.templ';

  test('is on for JSON and off for templates by default', () => {
    const project = MCProject.createEmpty();

    expect(isSchemaEnabled(json, project)).toBe(true);
    expect(isSchemaEnabled(templ, project)).toBe(false);
  });

  test('is configurable per extension and project', () => {
    const project = MCProject.createEmpty();
    project.attributes['schema.templ'] = 'true';
    expect(isSchemaEnabled(templ, project)).toBe(true);

    project.attributes['schema.enable'] = 'false';
    expect(isSchemaEnabled(templ, project)).toBe(false);
    expect(isSchemaEnabled(json, project)).toBe(false);
  });

  test('diagnostics respect ignores and diagnostic settings', () => {
    const ignored = MCProject.createEmpty();
    ignored.ignores.patterns.push('**/foo.json');
    expect(isSchemaDiagnosticsEnabled(json, ignored)).toBe(false);

    const disabled = MCProject.createEmpty();
    disabled.attributes['diagnostic.json'] = 'false';
    expect(isSchemaDiagnosticsEnabled(json, disabled)).toBe(false);
    expect(isSchemaEnabled(json, disabled)).toBe(true);
  });
});
