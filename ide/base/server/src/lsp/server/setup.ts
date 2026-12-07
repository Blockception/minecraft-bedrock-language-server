import { BulkRegistration, createConnection, InitializeResult, ProposedFeatures } from 'vscode-languageserver/node';
import { CodeActionService } from '../code-action/service';
import { CodeLensService } from '../code-lens/service';
import { CommandService } from '../commands/service';
import { DataSetService } from '../dataset/service';
import { CompletionService } from '../completion/service';
import { ConfigurationService } from '../configuration/service';
import { Database } from '../database/database';
import { DiagnoserService } from '../diagnostics/service';
import { DocumentHighlightService } from '../document-highlight/service';
import { DocumentManager, IDocumentManager } from '../documents/manager';
import { ExtensionContext } from '../extension';
import { FoldingService } from '../folding/service';
import { FormatService } from '../format/service';
import { HoverService } from '../hover/service';
import { InlayHintService } from '../inlay-hints/service';
import { InlineCompletionService } from '../inline-completion/service';
import { InlineValueService } from '../inline-values/service';
import { JsonSchemaService } from '../json-schema/service';
import { LanguageModelToolService } from '../language-model-tools/service';
import { ExtendedLogger } from '../logger/logger';
import { DocumentProcessor, PackProcessor, WorkspaceProcessor } from '../process';
import { DefinitionService, ImplementationService, ReferenceService, TypeDefinitionService } from '../references';
import { SemanticsServer } from '../semantics/service';
import { CapabilityBuilder } from '../services/capabilities';
import { ServiceManager } from '../services/collection';
import { SignatureService } from '../signatures/service';
import { DocumentSymbolService } from '../symbols/document-service';
import { WorkspaceSymbolService } from '../symbols/workspace-service';
import { RenameService } from '../rename/service';
import { LSPConfig } from '../config/config';

export function setupServer(config: LSPConfig) {
  // Create a connection for the server, using Node's IPC as a transport.
  // Also include all preview / proposed LSP features.
  const connection = createConnection(ProposedFeatures.all);

  const logger = new ExtendedLogger(connection.console);
  const manager = new ServiceManager(logger);
  const extension = new ExtensionContext(config, connection, manager, logger, {} as IDocumentManager, {} as Database);
  const documents = new DocumentManager(logger, extension);
  const database = new Database(logger, documents);
  extension.documents = documents;
  extension.database = database;

  const jsonSchemaService = new JsonSchemaService(logger, extension);
  const diagnoserService = new DiagnoserService(logger, extension, documents, jsonSchemaService);
  const documentProcessor = new DocumentProcessor(logger, extension, diagnoserService);
  const packProcessor = new PackProcessor(logger, extension, documentProcessor);
  const workspaceProcessor = new WorkspaceProcessor(logger, extension, packProcessor);

  manager
    // Essentials
    .add(new ConfigurationService(logger, extension), documents, database)
    // Non Essentials
    .add(
      jsonSchemaService,
      diagnoserService,
      documentProcessor,
      packProcessor,
      workspaceProcessor,
      new CodeActionService(logger, extension),
      new CodeLensService(logger, extension),
      new CommandService(logger, extension),
      new DataSetService(logger, extension),
      new CompletionService(logger, extension, jsonSchemaService),
      new DefinitionService(logger, extension),
      new DocumentHighlightService(logger, extension),
      new DocumentSymbolService(logger, extension),
      new FoldingService(logger, extension),
      new FormatService(logger, extension),
      new HoverService(logger, extension, jsonSchemaService),
      new InlayHintService(logger, extension),
      new InlineCompletionService(logger, extension),
      new ImplementationService(logger, extension),
      new InlineValueService(logger, extension),
      new LanguageModelToolService(logger, extension),
      new ReferenceService(logger, extension),
      new RenameService(logger, extension),
      new SemanticsServer(logger, extension),
      new SignatureService(logger, extension),
      new TypeDefinitionService(logger, extension),
      new WorkspaceSymbolService(logger, extension),
    );

  logger.info('starting minecraft server');

  //Initialize
  connection.onInitialize((params, token, workDoneProgress) => {
    workDoneProgress.begin('initializing', 0);

    logger.info('Initializing minecraft server', { version: config.version });
    const result: InitializeResult = {
      serverInfo: {
        name: 'bc-minecraft-language-server',
        version: config.version,
      },
      capabilities: {},
    };
    const builder = new CapabilityBuilder(result.capabilities);

    extension.parseClientCapabilities(params.capabilities);
    manager.onInitialize(builder, params, token, workDoneProgress);

    result.capabilities = builder.result();

    workDoneProgress.done();
    return result;
  });

  // This handler provides diagnostics
  connection.onInitialized(async () => {
    logger.info('Initialized minecraft server', { version: config.version });
    manager.setupHandlers(connection);

    //Registers any follow ups
    const register = BulkRegistration.create();
    manager.dynamicRegister(register);
    await connection.client.register(register);

    return manager.start();
  });

  // On shutdown handler
  connection.onShutdown(() => {
    logger.info('Shutting down server');
    manager.stop();
  });

  connection.onExit(() => {
    logger.info('exiting server');
    manager.dispose();
  });

  // Listen on the connection
  connection.listen();
}
