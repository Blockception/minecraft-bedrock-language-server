import { MCProject } from 'bc-minecraft-project';
import { Glob } from '../../files/glob';
import { getExtension } from '../../util';

/** The extensions that are validated against the schemas without the project asking for it */
const defaultExtensions = ['.json', '.jsonc', '.json5'];

/**
 * Whether schema support (diagnostics, completion and hover) applies to a file.
 * Configured through `.mcattributes`:
 * - `schema.enable=false` turns it off for the whole project
 * - `schema.<extension>=true|false` turns it on or off per extension
 *
 * Templating sources such as `.templ`, `.modl` and `.jsonte` are off by default,
 * as they often only match the schema after being compiled.
 */
export function isSchemaEnabled(uri: string, project: MCProject): boolean {
  if (project.attributes['schema.enable'] === 'false') return false;

  const extension = getExtension(uri).toLowerCase();
  const configured = project.attributes[`schema${extension}`];
  if (configured !== undefined) return configured !== 'false';

  return defaultExtensions.includes(extension);
}

/** The prefix of the `.mcattributes` keys that turn off validation for a glob pattern */
export const disablePrefix = 'schema.disable.';

/** Whether a `schema.disable.<glob>=true` attribute matches the file */
function isValidationDisabled(uri: string, project: MCProject): boolean {
  const patterns = Object.entries(project.attributes)
    .filter(([key, value]) => key.startsWith(disablePrefix) && value.trim() === 'true')
    .map(([key]) => key.slice(disablePrefix.length));

  // Match the readable path too, so patterns can contain spaces
  return patterns.length > 0 && (Glob.isMatch(uri, patterns) || Glob.isMatch(decodeURIComponent(uri), patterns));
}

/**
 * Schema diagnostics also respect the settings that turn off diagnostics.
 * Validation alone can be turned off, keeping completion and hover, with
 * a `.mcignore` pattern or a `schema.disable.<glob>=true` attribute.
 */
export function isSchemaDiagnosticsEnabled(uri: string, project: MCProject): boolean {
  if (!isSchemaEnabled(uri, project)) return false;
  if (Glob.isMatch(uri, project.ignores.patterns)) return false;
  if (isValidationDisabled(uri, project)) return false;
  if (project.attributes['diagnostic.enable'] === 'false') return false;

  return project.attributes[`diagnostic${getExtension(uri)}`] !== 'false';
}
