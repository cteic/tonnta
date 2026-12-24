import baseConfig from '@tonnta/eslint-config';

export default [
  ...baseConfig,
  {
    files: ['scripts/conditions-contract.spec.ts', 'vitest.contract.config.ts'],
    languageOptions: {
      parserOptions: {
        projectService: false,
        project: './tsconfig.contract.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['scripts/forecast-accuracy/**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: false,
        project: './scripts/forecast-accuracy/tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
];
