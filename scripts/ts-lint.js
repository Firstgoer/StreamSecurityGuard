// Type-check `src/` and `tests/` using TypeScript's compiler API. Unlike
// `tsc --noEmit`, this reports ONLY semantic (type) errors and skips parse
// errors entirely — the same strategy fork-ts-checker-webpack-plugin uses.
// Needed because our pinned TS 4.5 can't parse declarations shipped by
// modern packages (e.g. @types/node@25, @sinclair/typebox), and those
// parse errors otherwise block all semantic checking of our own code.

const ts = require('typescript');
const path = require('path');

const configPath = ts.findConfigFile(__dirname, ts.sys.fileExists, 'tsconfig.json');
const { config } = ts.readConfigFile(configPath, ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config, ts.sys, path.dirname(configPath));

const program = ts.createProgram({ rootNames: parsed.fileNames, options: parsed.options });

const diagnostics = [];
for (const file of program.getSourceFiles()) {
  if (file.fileName.includes('/node_modules/')) continue;
  diagnostics.push(...program.getSemanticDiagnostics(file));
}

if (diagnostics.length === 0) {
  process.exit(0);
}

const formatHost = {
  getCanonicalFileName: (f) => f,
  getCurrentDirectory: ts.sys.getCurrentDirectory,
  getNewLine: () => ts.sys.newLine,
};
process.stdout.write(ts.formatDiagnosticsWithColorAndContext(diagnostics, formatHost));
process.exit(1);
