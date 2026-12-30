import { MCProject } from 'bc-minecraft-project';
import { ErrorCode } from 'vscode-json-languageservice';
import { Diagnostic } from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { parseDisabledCodes } from '../diagnostics/diagnoser';

/** The code all schema diagnostics start with, disabling it disables every one of them */
export const schemaCode = 'json.schema';

const documentation = 'https://github.com/Blockception/Minecraft-Error-Codes/blob/main/json/schema.md';

/**
 * `vscode-json-languageservice` only gives a code to enum, const and deprecation problems,
 * the others can only be told apart by their message.
 * Each name has a section in the documentation, keep them in sync.
 */
const messages: [pattern: RegExp, name: string][] = [
  [/^Missing property "/, 'missing_property'],
  [/^Object is missing property /, 'missing_property'],
  [/^Property .* is not allowed\.$/, 'property_not_allowed'],
  [/^Incorrect type\. /, 'invalid_type'],
  [/^(Value is not accepted\. |Value must be )/, 'invalid_value'],
  [/^Value is (below|above) the /, 'number_range'],
  [/^Value is not divisible by /, 'multiple_of'],
  [/^String does not match the pattern of /, 'pattern_mismatch'],
  [/^String is (shorter|longer) than /, 'string_length'],
  [/^(String is not an? |Invalid color format\.)/, 'invalid_format'],
  [/^Array has too (few|many) items/, 'item_count'],
  [/^Array does not contain required item\./, 'item_count'],
  [/^Array has duplicate items\./, 'duplicate_items'],
  [/^Object has (more|fewer) properties than /, 'property_count'],
  [/^Matches a schema that is not allowed\./, 'not_allowed'],
  [/^Matches multiple schemas when only one must validate\./, 'multiple_matches'],
  // Not from the library, but how our own schemas word their `errorMessage`
  [/\bformat version\b/i, 'format_version'],
];

/** The last part of the code for a problem found by the json language service, such as `missing_property` */
export function getSchemaCodeName(item: Pick<Diagnostic, 'code' | 'message'>): string {
  // Before the messages, as schemas write their own deprecation messages
  if (item.code === ErrorCode.Deprecated) return 'deprecated';

  const message = typeof item.message === 'string' ? item.message : item.message.value;
  const match = messages.find(([pattern]) => pattern.test(message));
  if (match) return match[1];

  return item.code === ErrorCode.EnumValueMismatch ? 'invalid_value' : 'unknown';
}

/** Turns a problem found by the json language service into one of our diagnostics */
export function toSchemaDiagnostic(item: Diagnostic): Diagnostic {
  const name = getSchemaCodeName(item);

  return {
    ...item,
    code: `${schemaCode}.${name}`,
    source: 'mc',
    codeDescription: { href: `${documentation}#${name}` },
  };
}

export function isSchemaCode(code: Diagnostic['code']): boolean {
  return code === schemaCode || (typeof code === 'string' && code.startsWith(schemaCode + '.'));
}

/**
 * Removes the diagnostics that are disabled in the project's `.mcattributes` or by a `mc-disable` comment,
 * either by their own code or by `json.schema`.
 */
export function withoutDisabled(items: Diagnostic[], document: TextDocument, project: MCProject): Diagnostic[] {
  const { fileLevel, lineLevel } = parseDisabledCodes(document);

  return items.filter((item) => {
    const line = lineLevel.get(item.range.start.line);

    return ![schemaCode, String(item.code)].some(
      (code) =>
        project.attributes[`diagnostic.disable.${code}`] === 'true' || fileLevel.has(code) || line?.has(code) === true,
    );
  });
}
