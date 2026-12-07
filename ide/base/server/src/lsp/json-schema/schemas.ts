import { readFileSync } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { getLanguageService, LanguageService, SchemaConfiguration } from 'vscode-json-languageservice';
import { Diagnostic, Hover, Position } from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';

/** The url under which the schema repository refers to its own schemas */
const remoteRoot = 'https://raw.githubusercontent.com/Blockception/Minecraft-bedrock-json-schemas/main';
/** Codes from here on are syntax errors or schema loading problems, not schema violations */
const firstNonSchemaCode = 0x100;

/**
 * JSON schema support on top of `vscode-json-languageservice`, using the associations
 * from the schema repository's `vscode-settings.json` and the schema files next to it.
 */
export class JsonSchemas {
  private constructor(private readonly service: LanguageService) {}

  /**
   * @param folder The folder holding the schema repository's content
   * @param onError Called when a schema cannot be loaded
   */
  static load(folder: string, onError: (error: unknown, uri: string) => void = () => {}): JsonSchemas {
    const settings = JSON.parse(readFileSync(path.join(folder, 'vscode-settings.json'), 'utf8'));
    const localRoot = pathToFileURL(folder).toString().replace(/\/$/, '');

    // Also covers files that name the online schema in their `$schema`
    const toLocal = (uri: string) => uri.replace(remoteRoot, localRoot);
    const read = async (uri: string) => {
      if (!uri.startsWith('file:')) throw new Error(`only local schemas are supported: ${uri}`);

      return readFile(fileURLToPath(uri), 'utf8');
    };

    const schemas: SchemaConfiguration[] = settings['json.schemas'].map(
      (item: { url: string; fileMatch: string | string[] }) => ({
        uri: toLocal(item.url),
        fileMatch: [item.fileMatch].flat(),
      }),
    );

    const service = getLanguageService({
      schemaRequestService: (uri) =>
        read(toLocal(uri)).catch((error) => {
          onError(error, uri);
          throw error;
        }),
      workspaceContext: {
        resolveRelativePath: (relativePath, resource) => new URL(relativePath, resource).toString(),
      },
    });
    service.configure({ schemas });

    return new JsonSchemas(service);
  }

  /** Returns the schema violations; syntax errors are left to the editor */
  async validate(document: TextDocument): Promise<Diagnostic[]> {
    const parsed = this.parse(document);
    const items = await this.service.doValidation(document, parsed, {
      comments: 'ignore',
      trailingCommas: 'ignore',
    });

    // Not every syntax error has a code of its own, so compare with what the parser found
    const syntaxErrors = (parsed as unknown as { syntaxErrors: Diagnostic[] }).syntaxErrors.map(key);

    return (items as Diagnostic[])
      .filter((item) => !syntaxErrors.includes(key(item)))
      .filter((item) => typeof item.code !== 'number' || item.code < firstNonSchemaCode)
      .map((item) => ({ ...item, code: `json.schema.${item.code ?? "unknown"}`, source: 'mc', codeDescription: { href: `https://github.com/Blockception/Minecraft-Error-Codes/blob/main/json/schema.md#code${item.code ?? "unknown"}` } }));
  }

  complete(document: TextDocument, position: Position) {
    return this.service.doComplete(document, position, this.parse(document));
  }

  async hover(document: TextDocument, position: Position): Promise<Hover | undefined> {
    const result = await this.service.doHover(document, position, this.parse(document));

    return (result as Hover | null) ?? undefined;
  }

  private parse(document: TextDocument) {
    return this.service.parseJSONDocument(document);
  }
}

function key(item: Diagnostic): string {
  return `${item.range.start.line}:${item.range.start.character}:${item.message}`;
}
