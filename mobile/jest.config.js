module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/test-support/setup.js'],
  // Las imágenes solo existen en @3x y Jest no resuelve el sufijo de escala.
  moduleNameMapper: { 'assets/img/.+\\.webp$': '<rootDir>/test-support/asset.js' },
  // @noble, brotli y @react-navigation se publican como ESM: hay que pasarlos por Babel igual que a react-native.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|@noble|brotli|react-native-keychain|react-native-image-picker)/)',
  ],
};
