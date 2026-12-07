import { Diagnostic } from 'vscode-languageserver';
import { TextDocument } from '../documents';
import { IDocumentManager } from '../documents/manager';
import { ExtensionContext } from '../extension';
import { IExtendedLogger } from '../logger/logger';
import { DiagnoserService } from './service';

const range = { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } };
const schemaItem: Diagnostic = { message: 'schema', range };

function setup(validate: (doc: TextDocument) => Promise<Diagnostic[]>) {
  const sendDiagnostics = jest.fn(() => Promise.resolve());
  const logger = { withPrefix: () => logger, info: jest.fn(), debug: jest.fn() } as unknown as IExtendedLogger;
  const extension = {
    connection: { sendDiagnostics },
    state: { workspaces: { traversed: true } },
    database: { ProjectData: { get: () => undefined } },
  } as unknown as ExtensionContext;
  const documents = { onDidSave: jest.fn() } as unknown as IDocumentManager;

  return { service: new DiagnoserService(logger, extension, documents, { validate }), sendDiagnostics };
}

describe('DiagnoserService', () => {
  const doc = () => ({ uri: 'file:///workspace/a.json', version: 1, getText: () => '{}' }) as unknown as TextDocument;

  test('publishes the schema diagnostics it asked for, once', async () => {
    const { service, sendDiagnostics } = setup(() => Promise.resolve([schemaItem]));

    await service.diagnose(doc());

    expect(sendDiagnostics).toHaveBeenCalledTimes(1);
    expect(sendDiagnostics).toHaveBeenCalledWith({ uri: doc().uri, version: 1, diagnostics: [schemaItem] });
  });

  test('publishes nothing when the document changed while validating', async () => {
    const document = doc();
    const { service, sendDiagnostics } = setup(() => {
      Object.assign(document, { version: 2 });
      return Promise.resolve([schemaItem]);
    });

    await service.diagnose(document);

    expect(sendDiagnostics).not.toHaveBeenCalled();
  });
});
