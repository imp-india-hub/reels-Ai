import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'api/**/*', 'node_modules/**/*', 'src/**/*', '*.ts', '*.mjs'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
