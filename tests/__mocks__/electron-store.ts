const ElectronStore = jest.fn().mockImplementation(() => ({
  get: jest.fn(),
  set: jest.fn(),
  delete: jest.fn(),
  has: jest.fn(),
  clear: jest.fn(),
}));

export default ElectronStore;
