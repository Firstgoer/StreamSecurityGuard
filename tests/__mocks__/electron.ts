export const ipcMain = { handle: jest.fn(), on: jest.fn(), emit: jest.fn() };
export const ipcRenderer = { invoke: jest.fn(), send: jest.fn(), on: jest.fn() };
export const app = {
  getPath: jest.fn(() => '/tmp'),
  on: jest.fn(),
  whenReady: jest.fn(() => Promise.resolve()),
  setAsDefaultProtocolClient: jest.fn(),
  requestSingleInstanceLock: jest.fn(() => true),
  isPackaged: false,
};
export const safeStorage = {
  isEncryptionAvailable: jest.fn(() => false),
  encryptString: jest.fn(),
  decryptString: jest.fn(),
};
export const shell = { openExternal: jest.fn(() => Promise.resolve()) };
export const BrowserWindow = jest.fn();
export const WebContentsView = jest.fn();
export const contextBridge = { exposeInMainWorld: jest.fn() };
