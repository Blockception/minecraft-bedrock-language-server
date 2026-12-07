import * as fs from 'fs';
import * as path from 'path';

type LanguageModelToolContribution = {
  name: string;
  displayName?: string;
  modelDescription?: string;
  toolReferenceName?: string;
  canBeReferencedInPrompt?: boolean;
};

type ExtensionManifest = {
  activationEvents?: string[];
  contributes?: {
    languageModelTools?: LanguageModelToolContribution[];
  };
};

const manifestPath = path.resolve(__dirname, '..', 'package.json');

function readManifest(): ExtensionManifest {
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as ExtensionManifest;
}

describe('language model tools manifest', () => {
  it('activates when a language model tool is invoked directly', () => {
    const manifest = readManifest();
    const activationEvents = new Set(manifest.activationEvents ?? []);
    const toolNames = (manifest.contributes?.languageModelTools ?? []).map((tool) => tool.name);

    expect(toolNames).toEqual(
      expect.arrayContaining([
        'blockception_minecraft_workspaceEntities',
        'blockception_minecraft_currentFileDiagnostics',
        'blockception_minecraft_scaffoldProjectFiles',
      ]),
    );

    for (const toolName of toolNames) {
      expect(activationEvents).toContain(`onLanguageModelTool:${toolName}`);
    }
  });

  // Mirrors the checks VS Code runs before it accepts a contributed tool
  it('declares tools that VS Code accepts', () => {
    const tools = readManifest().contributes?.languageModelTools ?? [];

    for (const tool of tools) {
      expect(tool.name).toMatch(/^[\w-]+$/);
      expect(tool.displayName).toBeTruthy();
      expect(tool.modelDescription).toBeTruthy();

      if (tool.canBeReferencedInPrompt) {
        expect(tool.toolReferenceName).toBeTruthy();
      }
    }
  });
});
