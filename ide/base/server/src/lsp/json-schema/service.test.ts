import { MCAttributes, MCProject } from 'bc-minecraft-project';
import { Diagnostic } from 'vscode-languageserver';
import { TextDocument as LspDocument } from 'vscode-languageserver-textdocument';
import { TextDocument } from '../documents/text-document';
import { ExtensionContext } from '../extension';
import { IExtendedLogger } from '../logger/logger';
import { JsonSchemaService } from './service';

const range = { start: { line: 1, character: 0 }, end: { line: 1, character: 1 } };
const violation: Diagnostic = { code: 'json.schema.unknown', message: '', range };

/** Validates a document with one violation on its second line */
function validate(attributes: string, text = '{\n}'): Promise<Diagnostic[]> {
  const project: MCProject = { ...MCProject.createEmpty(), attributes: MCAttributes.parse(attributes) };
  const extension = {
    settings: { Diagnostics: { Enable: true, Json: true } },
    database: { WorkspaceData: { getProject: () => project } },
  } as unknown as ExtensionContext;
  const logger = { withPrefix: () => logger } as unknown as IExtendedLogger;
  const service = new JsonSchemaService(logger, extension);
  Object.assign(service, { _schemas: { validate: async () => [violation] } });

  const document = LspDocument.create('file:///workspace/pack/foo.json', 'json', 1, text);
  return service.validate(document as unknown as TextDocument);
}

describe('JsonSchemaService', () => {
  test('reports violations by default', async () => {
    expect(await validate('')).toEqual([violation]);
  });

  test.each(['json.schema', 'json.schema.unknown'])('%s can be turned off', async (code) => {
    expect(await validate(`diagnostic.disable.${code}=true`)).toEqual([]);
    expect(await validate('', `// mc-disable ${code}\n{}`)).toEqual([]);
    expect(await validate('', `// mc-disable-next-line ${code}\n{}`)).toEqual([]);
  });
});
