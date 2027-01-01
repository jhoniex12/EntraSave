// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // dist: web export output. src/lib/types.ts is an exact copy of the website's
    // client/src/lib/types.ts and keeps that file's style.
    ignores: ['dist/*', 'src/lib/types.ts'],
  },
]);
