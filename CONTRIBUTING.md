# Contributing to pi-anthropic-text-editor

Keep changes small, targeted, and tested.

Use Node.js 22.19+ (CI tests Node 22 and 24) and Bun 1.5.0. Before opening a PR:

```bash
npm ci
npm run check
npm test
npm pack --dry-run --ignore-scripts
```

Keep `package-lock.json` and `bun.lock` in sync with `package.json`. CI also uses `bun install --frozen-lockfile`.
The extension is distributed via Git, not npm. The pack check verifies the file list; it is not a publish step.

## Lint policy

`npm run check` runs TypeScript 7.1.2, Bun's built-in type-aware linter and formatter, then the policy fixtures in
`test/lint-policy.ts`. `npm run lint:fix` applies safe fixes and formatting. Neither command needs a separate linter
or formatter package. The scope is `src/**/*.ts`, `test/**/*.ts` and `vitest.config.ts`, excluding `dist` and `node_modules`.

The former Biome `recommended` preset and Bun's `correctness` category are not interchangeable. `.oxlintrc.json`
adds rules for cases such as loose equality, implicit `any` declarations, assignments in expressions and focused tests.
The explicit Biome overrides map as follows:

| Previous rule | Bun rule | Policy |
| --- | --- | --- |
| `noNonNullAssertion` | `typescript/no-non-null-assertion` | Error |
| `useImportType` | `typescript/consistent-type-imports`, `typescript/no-import-type-side-effects` | Error |
| `useConst` | `prefer-const` | Error |
| `noExplicitAny` | `typescript/no-explicit-any` | Error |
| `useNodejsImportProtocol` | `unicorn/prefer-node-protocol` | Off |
| `useLiteralKeys` | `dot-notation` | Off |
| `noControlCharactersInRegex` | `no-control-regex` | Off |
| `noEmptyInterface` | `typescript/no-empty-interface`, `allowInterfaces` in `typescript/no-empty-object-type` | Allowed |

## Tests

If behavior changes, update `README.md`, `CHANGELOG.md`, and tests.

Tests follow `#given X #when Y #then Z` naming with `// given / // when / // then` body comments.

Do not use `any`, `@ts-ignore`, or `@ts-expect-error`. Validate and narrow unknown data at boundaries.
