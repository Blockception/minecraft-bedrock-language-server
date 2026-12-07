import { Diagnoser } from 'bc-minecraft-bedrock-diagnoser';
import { Connection, DeleteFilesParams, Diagnostic } from 'vscode-languageserver';
import { getFilename } from '../../util';
import { TextDocument } from '../documents';
import { IDocumentManager } from '../documents/manager';
import { ExtensionContext } from '../extension';
import { JsonSchemaService } from '../json-schema/service';
import { IExtendedLogger } from '../logger/logger';
import { BaseService } from '../services/base';
import { IService } from '../services/service';
import { InternalContext } from './context';
import { InternalDiagnoser } from './diagnoser';

type DocumentReference = Pick<TextDocument, 'uri'> & Partial<Pick<TextDocument, 'version'>>;

export class DiagnoserService extends BaseService implements IService {
  name: string = 'diagnoser';
  private _diagnoser: Diagnoser<TextDocument, InternalDiagnoser>;

  constructor(
    logger: IExtendedLogger,
    extension: ExtensionContext,
    documents: IDocumentManager,
    private readonly _jsonSchemas: Pick<JsonSchemaService, 'validate'>,
  ) {
    logger = logger.withPrefix('[diagnoser]');
    super(logger, extension);

    const context = new InternalContext(logger, documents, () => extension.database.ProjectData);
    this._diagnoser = new Diagnoser(context);
  }

  setupHandlers(connection: Connection): void {
    this.addDisposable(connection.workspace.onDidDeleteFiles(this.onDidDeleteFiles.bind(this)));
  }

  /** Collects the diagnostics of every source and publishes them together */
  async diagnose(doc: TextDocument): Promise<void> {
    if (this.extension.state.workspaces.traversed === false) {
      this.logger.debug(`skipping diagnostics: ${getFilename(doc.uri)}`);
      return;
    }

    const start = Date.now();
    const { version } = doc;

    const items = [
      ...(this._diagnoser.process(doc)?.items ?? []),
      ...(await this._jsonSchemas.validate(doc)),
    ];

    // Changed while validating, the newer version gets its own run
    if (doc.version !== version) return;

    const dur = Date.now() - start;
    if (dur > 10) {
      this.logger.info('diagnosing done', {
        uri: doc.uri,
        ms: dur,
      });
    }

    return this.set(doc, items);
  }

  set(doc: DocumentReference, diagnostics: Diagnostic[]) {
    return this.extension.connection.sendDiagnostics({
      diagnostics,
      uri: doc.uri,
      version: doc.version,
    });
  }

  clear(doc: DocumentReference) {
    return this.set(doc, []);
  }

  onDidDeleteFiles(params: DeleteFilesParams) {
    params.files.forEach((file) => this.clear(file));
  }
}
