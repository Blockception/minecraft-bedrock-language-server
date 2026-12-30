import { Diagnostic, Range } from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { ExtensionContext } from '../extension';
import { IExtendedLogger } from '../logger/logger';
import { CodeActionBuilder } from './builder';
import { CodeActionService } from './service';

test('schema diagnostics get the schema quick fixes, and no identifier suggestions', async () => {
  const uri = 'file:///workspace/entities/foo.json';
  const forEach = jest.fn();
  const builder = new CodeActionBuilder(
    { textDocument: { uri }, range: Range.create(0, 0, 0, 1), context: { diagnostics: [] } },
    {
      document: TextDocument.create(uri, 'json', 1, '{}'),
      database: { WorkspaceData: { getFolder: () => 'file:///workspace' }, forEach },
      token: { isCancellationRequested: false },
    } as unknown as CodeActionBuilder['context'],
  );
  const service = new CodeActionService(
    { withPrefix: () => ({}) } as unknown as IExtendedLogger,
    {} as unknown as ExtensionContext,
  );
  const diag: Diagnostic = { code: 'json.schema.missing_property', message: '', range: Range.create(0, 0, 0, 1) };

  await service.findAction(builder, diag);

  expect(forEach).not.toHaveBeenCalled();
  expect(builder.out.map((action) => action.title)).toEqual([
    'Disable diagnostic code in project: json.schema.missing_property',
    "Disable 'json.schema.missing_property' for this file",
    "Disable 'json.schema.missing_property' for this line",
    'Disable JSON validation for .json files',
    'Disable JSON validation in folder entities',
  ]);
});
