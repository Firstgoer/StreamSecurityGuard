export const ipcMain = { handle: jest.fn(), on: jest.fn(), emit: jest.fn() };
export const ipcRenderer = { invoke: jest.fn(), send: jest.fn(), on: jest.fn(), removeListener: jest.fn() };
export const app = {
  getPath: jest.fn(() => '/tmp'),
  on: jest.fn(),
  whenReady: jest.fn(() => Promise.resolve()),
  setAsDefaultProtocolClient: jest.fn(),
  requestSingleInstanceLock: jest.fn(() => true),
  isPackaged: false,
  relaunch: jest.fn(),
  exit: jest.fn(),
};
export const safeStorage = {
  isEncryptionAvailable: jest.fn(() => false),
  encryptString: jest.fn(),
  decryptString: jest.fn(),
};
export const shell = { openExternal: jest.fn(() => Promise.resolve()) };
export const clipboard = { writeText: jest.fn() };
export const BrowserWindow = Object.assign(jest.fn(), {
  fromWebContents: jest.fn(),
});
export const WebContentsView = jest.fn();
export const contextBridge = { exposeInMainWorld: jest.fn() };
export const session = {
  fromPartition: jest.fn(() => ({
    setPermissionRequestHandler: jest.fn(),
    setPreloads: jest.fn(),
    loadExtension: jest.fn(() => Promise.resolve()),
    getPreloadScripts: jest.fn(() => []),
    registerPreloadScript: jest.fn(),
  })),
};
