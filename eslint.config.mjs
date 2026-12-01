import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/**
 * Architecture rules, enforced instead of remembered:
 *
 *  1. Atomic design imports go DOWN only:  views -> templates -> organisms -> molecules -> atoms
 *  2. Apps never import each other (they only share packages/*).
 *  3. Packages never import apps.
 *  4. The pure packages (contract, game-engine) stay framework-free.
 *
 * ESLint does not merge several `no-restricted-imports` blocks for one file (the last one wins),
 * so each scope below builds ONE combined list of banned patterns.
 */

const ban = (patterns, message) => patterns.map((group) => ({ group: [group], message }));

const APPS_MSG = 'Apps never import each other. Share code through packages/*.';
const PKG_MSG = 'Packages never import apps.';
const PURE_MSG = 'contract and game-engine are pure: no UI, framework or network imports.';
const ATOMIC_MSG = (folder) =>
  `A ${folder.slice(0, -1)} must not import from a higher layer (views -> templates -> organisms -> molecules -> atoms).`;

const layerPatterns = (name) =>
  name === 'views' ? ['@/views', '@/views/**', '**/views/**'] : [`@/components/${name}`, `@/components/${name}/**`, `**/${name}/**`];

// folder -> the layers it may NOT import
const atomicLayers = {
  atoms: ['molecules', 'organisms', 'templates', 'views'],
  molecules: ['organisms', 'templates', 'views'],
  organisms: ['templates', 'views'],
  templates: ['views'],
};

/** One scope = a root folder with its base bans, plus the atomic rules for its components folder. */
function scope({ root, componentsRoot, baseBans }) {
  const configs = [
    { files: [`${root}/**/*.{ts,tsx}`], rules: { 'no-restricted-imports': ['error', { patterns: baseBans }] } },
  ];
  if (componentsRoot) {
    for (const [folder, forbidden] of Object.entries(atomicLayers)) {
      configs.push({
        files: [`${componentsRoot}/${folder}/**/*.{ts,tsx}`],
        rules: {
          'no-restricted-imports': [
            'error',
            { patterns: [...baseBans, ...ban(forbidden.flatMap(layerPatterns), ATOMIC_MSG(folder))] },
          ],
        },
      });
    }
  }
  return configs;
}

const appBans = (otherApp) => ban([`@dotquiz/${otherApp}`, `@dotquiz/${otherApp}/**`, `**/apps/${otherApp}/**`], APPS_MSG);
const packageBans = ban(['@dotquiz/creator', '@dotquiz/creator/**', '@dotquiz/host', '@dotquiz/host/**', '**/apps/**'], PKG_MSG);
const pureBans = [
  ...packageBans,
  ...ban(['react', 'react-dom', 'next', 'next/**', 'socket.io', 'socket.io-client', '@dotquiz/ui'], PURE_MSG),
];

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/.next/**', '**/dist/**', '**/coverage/**', '**/next-env.d.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    },
  },
  ...scope({ root: 'apps/creator', componentsRoot: 'apps/creator/src/components', baseBans: appBans('host') }),
  ...scope({ root: 'apps/host', componentsRoot: 'apps/host/src/components', baseBans: appBans('creator') }),
  ...scope({ root: 'packages/ui', componentsRoot: 'packages/ui/src/components', baseBans: packageBans }),
  ...scope({ root: 'packages/contract', baseBans: pureBans }),
  ...scope({ root: 'packages/game-engine', baseBans: pureBans }),
  {
    files: ['**/*.cjs', 'scripts/**'],
    languageOptions: { globals: {
        module: 'writable',
        require: 'readonly',
        process: 'readonly',
        __dirname: 'readonly',
        console: 'readonly',
        URL: 'readonly',
        fetch: 'readonly',
        setTimeout: 'readonly',
        AbortSignal: 'readonly',
      },
    },
    // Best-effort cleanup (killing a process that may already be gone) is allowed to ignore errors.
    rules: { '@typescript-eslint/no-require-imports': 'off', 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
);
