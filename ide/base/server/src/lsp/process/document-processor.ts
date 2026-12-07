import { Languages } from '@blockception/ide-shared';
import {
  Connection,
  CreateFilesParams,
  DeleteFilesParams,
  RenameFilesParams,
  TextDocumentChangeEvent,
} from 'vscode-languageserver';
import { Glob } from '../../files/glob';
import { Processor } from '../../util';
import { DiagnoserService } from '../diagnostics/service';
import { ContentType } from '../documents/manager';
import { TextDocument } from '../documents/text-document';
import { ExtensionContext } from '../extension';
import { IExtendedLogger } from '../logger/logger';
import { BaseService } from '../services/base';
import { IService } from '../services/service';

/** Time to wait after the last change before diagnosing */
const changeDelay = 200;

export class DocumentProcessor extends BaseService implements IService {
  name: string = 'document processor';
  private _diagnoser: DiagnoserService;
  private _pending = new Map<string, NodeJS.Timeout>();

  constructor(logger: IExtendedLogger, extension: ExtensionContext, diagnoser: DiagnoserService) {
    super(logger.withPrefix('[doc pros]'), extension);
    this._diagnoser = diagnoser;
  }

  onInitialize(): void {
    //provides diagnostics and such
    const { documents } = this.extension;
    documents.onDidOpen(this.onDocumentChanged.bind(this));
    documents.onDidSave(this.onDocumentChanged.bind(this));
    documents.onDidChangeContent(this.onContentChanged.bind(this));
    documents.onDidClose((e) => clearTimeout(this._pending.get(e.document.uri)));
  }

  /** JSON is also diagnosed while typing, the project data is only updated on open and save */
  private onContentChanged({ document }: TextDocumentChangeEvent<TextDocument>) {
    const { uri, languageId } = document;
    if (languageId !== Languages.JsonIdentifier && languageId !== Languages.JsonCIdentifier) return;

    clearTimeout(this._pending.get(uri));
    this._pending.set(
      uri,
      setTimeout(() => {
        this._pending.delete(uri);
        const doc = this.extension.documents.get(uri);
        if (doc) this.diagnose(doc)?.catch((error) => this.logger.recordError(error, uri));
      }, changeDelay),
    );
  }

  setupHandlers(connection: Connection): void {
    this.addDisposable(
      connection.workspace.onDidCreateFiles(this.onDidCreateFiles.bind(this)),
      connection.workspace.onDidDeleteFiles(this.onDidDeleteFiles.bind(this)),
      connection.workspace.onDidRenameFiles(this.onDidRenameFiles.bind(this)),
    );
  }

  private onDocumentChanged(e: TextDocumentChangeEvent<TextDocument>) {
    const doc = this.extension.documents.get(e.document.uri, e.document, e.document.languageId);
    if (doc === undefined) return;

    this.process(doc);
    return this.diagnose(doc);
  }

  get(uri: string): TextDocument;
  get(uri: string, content: ContentType): TextDocument;
  get(uri: string, content: ContentType, languageID: string): TextDocument;
  get(uri: string, content?: ContentType, languageID?: string): TextDocument | undefined {
    return this.extension.documents.get(uri, content, languageID);
  }

  delete(uri: string) {
    this.extension.database.ProjectData.deleteFile(uri);
    this._diagnoser.clear({ uri });
  }

  /**
   *
   * @param document
   */
  process(document: TextDocument): void | Promise<void> {
    const conf = document.configuration();

    try {
      if (conf.ignores.patterns.length == 0 || !Glob.isMatch(document.uri, conf.ignores.patterns)) {
        const conflicts = this.extension.database.ProjectData.process(document);

        return this.revalidateConflicts(conflicts);
      } else {
        this.logger.info(`ignoring file ${document.uri}`);
      }
    } catch (error) {
      this.logger.recordError(error, document);
    }
  }

  /**
   * Re-runs diagnostics for documents that lost an identifier to the document
   * that was just processed, so a now-stale "duplicate identifier" diagnostic
   * doesn't linger, and the file that now holds the duplicate gets flagged.
   * Goes through the queue processor so a large batch of conflicts yields to
   * the event loop instead of diagnosing every document in one go.
   * @param uris The uris of the documents that got overwritten
   */
  private revalidateConflicts(uris: string[]): Promise<void> {
    return Processor.forEach(uris, (uri) => {
      const doc = this.extension.documents.get(uri);
      if (doc) return this.diagnose(doc);
    });
  }

  diagnose(doc: TextDocument): void | Promise<void> {
    return this._diagnoser.diagnose(doc);
  }

  private onDidDeleteFiles(params: DeleteFilesParams) {
    this.logger.debug('received deleted files', params);

    params.files.forEach((file) => this.delete(file.uri));
  }

  private onDidCreateFiles(params: CreateFilesParams) {
    this.logger.debug('received created files', params);

    params.files.forEach((file) => {
      const doc = this.extension.documents.get(file.uri);
      if (doc === undefined) return;

      return this.process(doc);
    });
  }

  private onDidRenameFiles(params: RenameFilesParams) {
    this.logger.debug('received files rename', params);

    params.files.forEach((file) => this.delete(file.oldUri));
    params.files.forEach((file) => {
      const doc = this.extension.documents.get(file.newUri);
      if (doc === undefined) return;

      return this.process(doc);
    });
  }
}
