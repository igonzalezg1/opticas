/* eslint-env jest */
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: () => Promise.resolve(null),
    setItem: () => Promise.resolve(),
    removeItem: () => Promise.resolve(),
  },
}));
jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: { AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AfterFirstUnlockThisDeviceOnly' },
  getGenericPassword: () => Promise.resolve(false),
  setGenericPassword: () => Promise.resolve(),
  resetGenericPassword: () => Promise.resolve(),
}));
jest.mock('react-native-blob-util', () => ({
  fs: {
    dirs: { CacheDir: '/tmp' },
    readFile: () => Promise.resolve(''),
    writeFile: () => Promise.resolve(0),
  },
  open: { pick: () => Promise.resolve(null), file: () => Promise.resolve() },
}));
