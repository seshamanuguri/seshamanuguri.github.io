import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'private/**/*', 'drafts/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
