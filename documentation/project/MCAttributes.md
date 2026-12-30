# Mcattributes

This file stores any of the settings/attributes related to the project. If no attributes are specified, the plugin will fall back onto plugin settings.

**Example**

```ini
diagnostic.enable=true
diagnostic.objective=true
diagnostic.tags=true
diagnostic.mcfunction=true
```

## Settings

This vscode plugin responds to the following settings/attributes:

| Attribute                       | Description                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `education.enable`              | Disable or enable education edition for this project                           |
| `diagnostic.enable`             | Disable or enable diagnostics for this project                                 |
| `diagnostic.json`               | Disable or enable diagnostics for json in this project                         |
| `diagnostic.lang`               | Disable or enable diagnostics for language in this project                     |
| `diagnostic.mcfunction`         | Disable or enable diagnostics for mcfunction in this project                   |
| `diagnostic.<extension>`        | Disable or enable diagnostics for **any** file extension (e.g. `diagnostic.templ=false`, `diagnostic.modl=false`), not just the extensions listed above. The extension is taken from the actual filename on disk, including its Molang checks. |
| `diagnostic.objective`          | Disable or enable diagnostics for objectives in this project                   |
| `diagnostic.tags`               | Disable or enable diagnostics for tags in this project                         |
| `diagnostic.disable.<code>`     | Set to `true` to disable a specific diagnostic code project-wide (e.g. `diagnostic.disable.behaviorpack.entity.missing=true`) |
| `schema.enable`                 | Disable or enable JSON schema validation, completion and hover for this project |
| `schema.<extension>`            | Disable or enable JSON schema validation, completion and hover per extension (e.g. `schema.templ=true`). On by default for `json`, `jsonc` and `json5`, off for any other extension |
| `schema.disable.<glob>`         | Set to `true` to disable JSON schema validation (not completion or hover) for files matching the glob pattern (e.g. `schema.disable.**/generated/**=true`) |
| `completion.json`               | Disable or enable JSON completion in this project                              |
| `completion.lang.comments`      | Disable or enable lang file comment completion in this project                 |
| `completion.lang.dynamic`       | Disable or enable dynamic lang file completion in this project                 |

## Configuring JSON schema validation

JSON files are checked against the Minecraft JSON schemas by the language server. Which schema a file gets depends on its name and folder, see [JSON Validation](../Json%20Validation.md). Schema warnings use codes that start with `json.schema`, such as `json.schema.missing_property`, see [the list of codes](https://github.com/Blockception/Minecraft-Error-Codes/blob/main/json/schema.md).

### Templating sources

Files with other extensions, such as `.templ`, `.modl` or `.jsonte`, get no schema support unless you turn it on. VS Code also has to open them as JSON, so add both:

```ini
## .mcattributes
schema.templ=true
```

```json
// .vscode/settings.json
{ "files.associations": { "*.templ": "jsonc" } }
```

### Turning validation off

| To turn off                                         | Use                                                              | Completion and hover |
| --------------------------------------------------- | ---------------------------------------------------------------- | -------------------- |
| Everything schema related in the project            | `schema.enable=false`                                            | Off                  |
| Everything schema related for one extension         | `schema.<extension>=false`                                       | Off                  |
| Validation for files matching a glob pattern        | `schema.disable.<glob>=true`                                     | Kept                 |
| Validation for files or folders                     | A pattern in [`.mcignore`](MCIgnore.md)                          | Kept                 |
| All diagnostics for an extension, schema included  | `diagnostic.<extension>=false` (e.g. `diagnostic.json=false`)  | Kept                 |
| All diagnostics, schema included                    | `diagnostic.enable=false`, or the `BC-MC.Diagnostics.Enable` / `BC-MC.Diagnostics.Json` setting | Kept |
| Schema warnings in the whole project                | `diagnostic.disable.json.schema=true`                            | Kept                 |
| Schema warnings in one file or on one line          | `// mc-disable json.schema` or `// mc-disable-next-line json.schema`, see [mc-disable](../mc-disable.md) | Kept |

The quick fixes on a schema warning add a `schema.disable` line for you, for the file's extension or its folder:

```ini
schema.disable.**/*.templ=true
schema.disable.**/behavior_pack/entities/**=true
```

Glob patterns are matched against the full path of the file, so `**/` at the start matches any parent folder. A pattern can't contain `#` or `=`, because those start a comment or the value in `.mcattributes`.

In `diagnostic.disable`, `mc-disable` and `mc-disable-next-line`, `json.schema` covers every schema warning. Use a full code to turn off only that kind, e.g. `diagnostic.disable.json.schema.missing_property=true`.

Changes to `.mcattributes` and `.mcignore` take effect when the file is saved.

## Disabling diagnostics (including Molang) for templating file extensions

Templating tools (e.g. [JSONte](https://github.com/stirante/jsonte)) often use their own extensions such as `.templ` or `.modl` for source files that still contain Molang-looking strings. Since file-type detection is based on the containing folder (e.g. `entities/`) rather than the extension, these files are otherwise diagnosed just like a regular `.json` file, including Molang validation.

To turn off **all** diagnostics (Molang included) for such an extension project-wide, add it to `.mcattributes`:

```ini
diagnostic.templ=false
diagnostic.modl=false
```

If you only want to exclude specific files or folders instead of a whole extension, use path/glob patterns in [`.mcignore`](MCIgnore.md) — ignored files are skipped by diagnostics entirely.
