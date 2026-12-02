module.exports = {
  preset: '@react-native/jest-preset',
  // @noble y @react-navigation se publican como ESM: hay que pasarlos por Babel igual que a react-native.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|@noble|react-native-keychain|react-native-image-picker)/)',
  ],
};
