import { setupServer } from 'bc-minecraft-lsp';
import path from 'path';
import { Version } from './version';

setupServer({
  version: Version,
  // The bundled server lives in `lsp/`, next to the copied schemas
  schemas: path.join(__dirname, '..', 'minecraft-bedrock-schemas'),
});
