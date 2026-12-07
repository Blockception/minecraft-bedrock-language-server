import { Pack, PackType, TextDocument } from 'bc-minecraft-bedrock-project';
import { MCIgnore } from 'bc-minecraft-project';
import { BehaviorPack } from '../diagnostics/behavior-pack';
import { format_diagnose_path } from '../diagnostics/format';
import { diagnose_language_document } from '../diagnostics/minecraft';
import { ResourcePack } from '../diagnostics/resource-pack';
import { SkinPack } from '../diagnostics/skin-pack/skin-pack';
import { WorldPack } from '../diagnostics/world-pack/world-pack';
import { DiagnoserContext } from './diagnoser-context';
import { DiagnosticsBuilder, DocumentDiagnosticsBuilder } from './diagnostics-builder';
import { DiagnosticSeverity } from './severity';

import path from 'path';

/**The object that is responsible for diagnosing minecraft bedrock files*/
export class Diagnoser<
  T extends TextDocument = TextDocument,
  B extends DiagnosticsBuilder<T> = DiagnosticsBuilder<T>,
> {
  /**The context needed to perform diagnostics*/
  readonly context: DiagnoserContext<T, B>;

  /**Cache for projectData.get() results, active only during processFolder/processPack*/
  private _packCache: Map<string, Pack> | null = null;

  /**Create a new instance of Diagnoser
   * @param context The context needed to perform diagnostics*/
  constructor(context: DiagnoserContext<T, B>) {
    this.context = context;
  }

  /** process and diagnoses the given document
   * @param doc The textdocument to process or the uri to the document
   * @returns The builder with the diagnostics of the document, or undefined if it was skipped*/
  process(doc: T | string): B | undefined {
    if (typeof doc === 'string') {
      const temp = this.context.getDocument(doc);

      if (!temp) return undefined;
      doc = temp;
    }

    let pack: Pack | undefined;
    if (this._packCache !== null) {
      pack = this._packCache.get(doc.uri);
      if (pack === undefined) {
        pack = this.context.getProjectData().projectData.get(doc);
        if (pack !== undefined) {
          this._packCache.set(doc.uri, pack);
        }
      }
    } else {
      pack = this.context.getProjectData().projectData.get(doc);
    }
    if (!pack) return undefined;

    //Check if diagnostics was disabled
    const ext = path.extname(doc.uri);

    //Check if diagnostics for this file type is disabled
    if (pack.context.attributes['diagnostic' + ext] === 'false') return undefined;

    const builder = this.context.getDiagnoser(doc, pack.context);
    if (!builder) return undefined;

    const diagnoser = builder as B & DocumentDiagnosticsBuilder<T>;
    diagnoser.document = doc;

    try {
      //diagnose path
      format_diagnose_path(pack, doc.uri, diagnoser);

      //Language file?
      if (doc.uri.endsWith('.lang')) {
        diagnose_language_document(diagnoser, pack);
      } else {
        //Check per pack
        switch (pack.type) {
          case PackType.behavior_pack:
            BehaviorPack.diagnose_document(diagnoser);
            break;

          case PackType.resource_pack:
            ResourcePack.diagnose_document(diagnoser);
            break;

          case PackType.skin_pack:
            SkinPack.diagnose_document(diagnoser);
            break;

          case PackType.world:
            WorldPack.diagnose_document(diagnoser);
            break;
        }
      }
    } catch (err: any) {
      let msg;

      if (err.message && err.stack) {
        msg = `${err.message}\n\t${err.stack}`;
      } else {
        msg = JSON.stringify(err);
      }

      diagnoser.add({ character: 0, line: 0 }, msg, DiagnosticSeverity.error, 'debugger.internal.exception');
    }

    return builder;
  }

  /**Diagnoses the entire given folder
   * @param folder The folder to retrieve files of
   * @param ignores The pattern to ignore on files
   * @returns The builders of the files that were diagnosed*/
  processFolder(folder: string, ignores: MCIgnore): B[] {
    const files = this.context.getFiles(folder, ['*'], ignores);
    const out: B[] = [];

    this._packCache = new Map();
    try {
      for (let I = 0; I < files.length; I++) {
        const result = this.process(files[I]);
        if (result) out.push(result);
      }
    } finally {
      this._packCache = null;
    }

    return out;
  }

  /**process the entire given pack
   * @param pack The pack to process
   * @returns The builders of the files that were diagnosed*/
  processPack(pack: Pack): B[] {
    return this.processFolder(pack.folder, pack.context.ignores);
  }
}
