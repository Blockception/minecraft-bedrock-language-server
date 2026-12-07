import { TextDocument } from 'bc-minecraft-bedrock-project';
import { MCProject } from 'bc-minecraft-project';
import { DiagnosticsBuilder, DiagnosticsBuilderContent } from './diagnostics-builder';

/**The context needed for the Diagnoser*/
export interface DiagnoserContext<
  T extends TextDocument = TextDocument,
  B extends DiagnosticsBuilder<T> = DiagnosticsBuilder<T>,
> extends DiagnosticsBuilderContent<T> {
  /**Creates the builder that collects the diagnostics of a document, return undefined to skip the document
   * @param doc The textdocument object to process
   * @param project The project settings related to the textdocument*/
  getDiagnoser(doc: T, project: MCProject): B | undefined;
}
