import eslint from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['legacy/**', 'node_modules/**'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,js,mjs,cjs}'],
    plugins: { boundaries },
    settings: {
      'boundaries/elements': [
        { type: 'api', pattern: 'apps/api/**' },
        { type: 'web', pattern: 'apps/web/**' },
        { type: 'contracts', pattern: 'packages/contracts/**' },
        { type: 'domain', pattern: 'packages/domain/**' },
        { type: 'sim', pattern: 'packages/sim/**' },
        { type: 'lust', pattern: 'packages/lust/**' },
        { type: 'content', pattern: 'packages/content/**' },
        { type: 'ui', pattern: 'packages/ui/**' },
      ],
      'boundaries/include': ['apps/**', 'packages/**'],
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            {
              from: { element: { type: 'api' } },
              allow: { to: { element: { types: ['api', 'contracts', 'domain', 'sim', 'content', 'lust'] } } },
            },
            {
              from: { element: { type: 'web' } },
              allow: { to: { element: { types: ['web', 'contracts', 'ui'] } } },
            },
            {
              from: { element: { type: 'contracts' } },
              allow: { to: { element: { type: 'contracts' } } },
            },
            {
              from: { element: { type: 'domain' } },
              allow: { to: { element: { type: 'domain' } } },
            },
            {
              from: { element: { type: 'sim' } },
              allow: { to: { element: { types: ['sim', 'domain', 'content', 'lust'] } } },
            },
            {
              from: { element: { type: 'content' } },
              allow: { to: { element: { type: 'content' } } },
            },
            {
              from: { element: { type: 'ui' } },
              allow: { to: { element: { type: 'ui' } } },
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@prisma/*', 'prisma'],
              message: 'Domain code must not depend on database adapters.',
            },
            {
              group: [
                'fastify',
                '@fastify/*',
                'express',
                'koa',
                'hono',
                'http',
                'https',
                'node:http',
                'node:https',
              ],
              message: 'Domain code must not depend on HTTP adapters.',
            },
            {
              group: ['react', 'react-dom'],
              message: 'Domain code must not depend on the UI.',
            },
          ],
        },
      ],
    },
  },
);
