const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  globalIgnores(['dist', '.expo', 'node_modules']),
  expoConfig,
  {
    files: ['plugins/**/*.js', 'tests/**/*.{js,mjs,cjs}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'import/no-unresolved': 'off',
    },
  },
]);
