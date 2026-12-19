import * as fs from 'fs';
import * as path from 'path';

const root = path.join(__dirname, '..', '..');

// src/main/app-updates.ts installs updates with quitAndInstall(false, true): a visible installer
// that needs no clicks only because of this include. Without it an update would stop on the
// install-mode and finish pages.
describe('NSIS include for click-free updates', () => {
  // A Windows checkout (the release workflow) may turn line endings into CRLF.
  const read = (...parts: string[]) => fs.readFileSync(path.join(root, ...parts), 'utf8').replace(/\r\n/g, '\n');
  const yml = read('electron-builder.yml');
  const nsh = read('assets', 'installer.nsh');

  it('electron-builder.yml includes assets/installer.nsh', () => {
    expect(yml).toMatch(/^ {2}include: assets\/installer\.nsh$/m);
  });

  it('skips the install-mode page and the finish page when updating, and starts the app', () => {
    expect(nsh).toMatch(/!macro customInstallMode[\s\S]*\$\{if\} \$\{isUpdated\}[\s\S]*StrCpy \$isForceCurrentInstall "1"[\s\S]*!macroend/);
    expect(nsh).toMatch(/!macro customFinishPage[\s\S]*!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipFinishPageIfUpdated[\s\S]*!insertmacro MUI_PAGE_FINISH[\s\S]*!macroend/);
    expect(nsh).toMatch(/Function SkipFinishPageIfUpdated[\s\S]*\$\{if\} \$\{isForceRun\}[\s\S]*Call StartApp[\s\S]*Abort[\s\S]*FunctionEnd/);
  });

  it('keeps the finish page with "Run" for fresh installs', () => {
    expect(nsh).toMatch(/!define MUI_FINISHPAGE_RUN\n/);
    expect(nsh).toMatch(/!define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"/);
  });
});
