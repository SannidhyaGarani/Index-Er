export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'functions/**', 'coverage/**']
  },
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true }
      }
    },
    rules: {
      'no-debugger': 'error',
      'no-duplicate-case': 'error',
      'no-empty': 'off',
      'no-unreachable': 'error',
      'eqeqeq': ['warn', 'smart']
    }
  }
];
