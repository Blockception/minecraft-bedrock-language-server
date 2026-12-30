import { MCAttributes, MCProject } from 'bc-minecraft-project';
import { isSchemaDiagnosticsEnabled, isSchemaEnabled } from '../../json-schema/settings';
import { CodeActionBuilder } from '../builder';
import { jsonSchema } from './json-schema';

const workspace = 'file:///workspace';

/** Runs the quick fixes for a file and returns the lines they would add */
function lines(uri: string): string[] {
  const out: string[] = [];
  const builder = {
    context: { document: { uri }, database: { WorkspaceData: { getFolder: () => workspace } } },
    push: (action: { command: { arguments: string[] } }) => out.push(action.command.arguments[1]),
  } as unknown as CodeActionBuilder;
  const range = { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } };

  jsonSchema(builder, { code: 'json.schema.invalid_type', message: '', range });
  return out;
}

/** A project with the given lines in its `.mcattributes` */
function project(content: string): MCProject {
  return { ...MCProject.createEmpty(), attributes: MCAttributes.parse(content) };
}

describe('schema quick fixes', () => {
  test.each([
    'file:///workspace/behavior_pack/entities/foo.json',
    'file:///workspace/My%20Pack%20%28BP%29/entities/foo.json',
  ])('the added lines turn off validation of %s', (uri) => {
    const added = lines(uri);
    expect(added).toHaveLength(2);

    for (const line of added) {
      expect(isSchemaDiagnosticsEnabled(uri, project(line))).toBe(false);
      expect(isSchemaEnabled(uri, project(line))).toBe(true);
    }
  });

  test('the folder fix leaves other folders alone', () => {
    const [, folder] = lines('file:///workspace/behavior_pack/entities/foo.json');

    expect(isSchemaDiagnosticsEnabled('file:///workspace/behavior_pack/items/foo.json', project(folder))).toBe(true);
  });

  test('offers no folder fix for a file in the workspace root', () => {
    expect(lines('file:///workspace/manifest.json')).toEqual(['schema.disable.**/*.json=true']);
  });
});
