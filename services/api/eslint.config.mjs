import { nodeConfig } from '@city-runner/eslint-config';

export default [
  ...nodeConfig,
  {
    files: ['test/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.test.json',
        projectService: false,
        tsconfigRootDir: process.cwd(),
      },
    },
  },
];
