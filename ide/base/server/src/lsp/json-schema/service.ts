import { Languages } from '@blockception/ide-shared';
import { MCProject } from 'bc-minecraft-project';
import { CompletionItem, Diagnostic, Hover, Position } from 'vscode-languageserver';
import { parseDisabledCodes } from '../diagnostics/diagnoser';
import { TextDocument } from '../documents/text-document';
import { ExtensionContext } from '../extension';
import { IExtendedLogger } from '../logger/logger';
import { BaseService } from '../services/base';
import { IService } from '../services/service';
import { JsonSchemas } from './schemas';
import { isSchemaDiagnosticsEnabled, isSchemaEnabled } from './settings';

/** Provides what the JSON schemas know about a document, to the services that ask for it */
export class JsonSchemaService extends BaseService implements IService {
  name: string = 'json schema';
  private _schemas: JsonSchemas | undefined;

  constructor(logger: IExtendedLogger, extension: ExtensionContext) {
    super(logger.withPrefix('[json schema]'), extension);
  }

  onInitialize(): void {
    const folder = this.extension.config.schemas;
    if (folder === undefined) return;

    try {
      this._schemas = JsonSchemas.load(folder, (error, uri) => this.logger.recordError(error, uri));
    } catch (error) {
      this.logger.recordError(error, folder);
    }
  }

  /** Returns the schema diagnostics of a document, none when validation is turned off for it */
  async validate(document: TextDocument): Promise<Diagnostic[]> {
    if (!this.applies(document)) return [];

    const { Enable, Json } = this.extension.settings.Diagnostics;
    const project = this.project(document);
    if (!Enable || !Json || !isSchemaDiagnosticsEnabled(document.uri, project)) return [];
    if (project.attributes['diagnostic.disable.json.schema'] === 'true') return [];

    const disabled = parseDisabledCodes(document);
    if (disabled.fileLevel.has('json.schema')) return [];

    try {
      const items = await this._schemas!.validate(document);

      // Besides `json.schema` for all of them, each code can be turned off on its own
      return items.filter((item) => {
        const code = String(item.code);
        const line = disabled.lineLevel.get(item.range.start.line);

        return (
          project.attributes[`diagnostic.disable.${code}`] !== 'true' &&
          !disabled.fileLevel.has(code) &&
          !line?.has(code) &&
          !line?.has('json.schema')
        );
      });
    } catch (error) {
      this.logger.recordError(error, document.uri);
      return [];
    }
  }

  async complete(document: TextDocument, position: Position): Promise<CompletionItem[]> {
    if (!this.applies(document)) return [];

    const result = await this._schemas!.complete(document, position);
    return (result?.items ?? []) as CompletionItem[];
  }

  async hover(document: TextDocument, position: Position): Promise<Hover | undefined> {
    if (!this.applies(document)) return undefined;

    return this._schemas!.hover(document, position);
  }

  private applies(document: TextDocument): boolean {
    return this._schemas !== undefined && isJson(document) && isSchemaEnabled(document.uri, this.project(document));
  }

  /**
   * The workspace's settings rather than `document.configuration()`: reloading
   * adds new packs next to the old ones, which keep the old settings.
   */
  private project(document: TextDocument): MCProject {
    return this.extension.database.WorkspaceData.getProject(document.uri, this.extension.settings);
  }
}

function isJson(document: TextDocument): boolean {
  return document.languageId === Languages.JsonIdentifier || document.languageId === Languages.JsonCIdentifier;
}

