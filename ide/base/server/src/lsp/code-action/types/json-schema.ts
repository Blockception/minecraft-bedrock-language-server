import { Commands } from '@blockception/ide-shared';
import { MCAttributes } from 'bc-minecraft-project';
import { CodeActionKind, Diagnostic } from 'vscode-languageserver';
import { getExtension, Vscode } from '../../../util';
import { disablePrefix } from '../../json-schema/settings';
import { CodeActionBuilder } from '../builder';

/** The characters that have a special meaning in a glob pattern */
const globCharacters = /[*?{}()[\]!+@|]/g;

/** Quick fixes that turn off schema validation for the file's extension or folder */
export function jsonSchema(builder: CodeActionBuilder, diag: Diagnostic): void {
  const { document, database } = builder.context;
  const workspace = database.WorkspaceData.getFolder(document.uri);
  if (!workspace) return;

  const add = (title: string, pattern: string) => {
    // These characters cannot be part of a `.mcattributes` key
    if (/[#=]/.test(pattern)) return;

    builder.push({
      title,
      kind: CodeActionKind.QuickFix,
      diagnostics: [diag],
      command: {
        title,
        command: Commands.Files.Append,
        arguments: [Vscode.join(workspace, MCAttributes.filename), `${disablePrefix}${pattern}=true`],
      },
    });
  };

  const extension = getExtension(document.uri);
  add(`Disable JSON validation for ${extension} files`, `**/*${extension}`);

  const relative = decodeURIComponent(document.uri).slice(decodeURIComponent(workspace).length).replace(/^\//, '');
  const folder = relative.split('/').slice(0, -1).join('/');
  if (folder !== '') {
    add(`Disable JSON validation in folder ${folder}`, `**/${folder.replace(globCharacters, '\\$&')}/**`);
  }
}
