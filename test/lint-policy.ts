import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// Exercise the package scripts, including their globs, without putting invalid TS in the project.
const root = mkdtempSync(join(tmpdir(), "editor-lint-"));

function write(file: string, source: string) {
	const path = join(root, file);
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, source);
}

function run(script: string, status: number) {
	const result = spawnSync("bun", ["run", script], {
		cwd: root,
		encoding: "utf8",
		env: { ...process.env, NO_COLOR: "1" },
	});
	const output = result.stdout + result.stderr;
	assert.equal(result.status, status, output);
	return output;
}

try {
	for (const file of ["package.json", ".oxlintrc.json", ".oxfmtrc.json", ".gitignore"]) {
		copyFileSync(file, join(root, file));
	}
	// Simulate a hoisted transitive dependency without installing anything.
	write("node_modules/fixture-dep/package.json", '{"name":"fixture-dep","version":"1.0.0"}');
	write("node_modules/fixture-dep/index.js", "export const value = 1;");

	const violations: [string, string][] = [
		["typescript(no-explicit-any)", "export type Unsafe = any;"],
		["typescript(no-non-null-assertion)", "export const first = (xs: string[]) => xs[0]!;"],
		["typescript(consistent-type-imports)", 'import { Stats } from "node:fs"; export type Info = Stats;'],
		["typescript(no-import-type-side-effects)", 'import { type Stats } from "node:fs"; export type Info = Stats;'],
		["eslint(prefer-const)", "let n = 1; export { n };"],
		["eslint(no-var)", "export var n = 1;"],
		["eslint(eqeqeq)", "export const zero = (n: number) => n == 0;"],
		["eslint(no-debugger)", "debugger;"],
		["eslint(no-unused-vars)", "const unused = 1;"],
		["eslint(no-undef)", "export const typo = notDeclared;"],
		["eslint(no-dupe-keys)", "export const obj = { a: 1, a: 2 };"],
		["eslint(no-const-assign)", "export const fixed = 1; fixed = 2;"],
		["eslint(curly)", "export function f(x: boolean) { if (x) return 1; return 2; }"],
		["import(no-extraneous-dependencies)", 'export { value } from "fixture-dep";'],
		["eslint(no-restricted-syntax)", "export let implicit;"],
		["eslint(no-restricted-syntax)", "let n = 1; export const value = (n = 2);"],
		["typescript(ban-ts-comment)", "// @ts-ignore\nexport const x = 1;"],
		["typescript(ban-ts-comment)", "// @ts-expect-error: deliberate\nexport const x = 1;"],
		["vitest(no-focused-tests)", 'import { it } from "vitest"; it.only("focused", () => 1);'],
		["vitest(no-disabled-tests)", 'import { it } from "vitest"; it.skip("disabled", () => 1);'],
		["typescript(no-floating-promises)", "Promise.resolve(1);"],
	];
	const fixtures = violations.map(([rule, source], index) => {
		const file = rule.startsWith("vitest")
			? `test/nested/${index}.test.ts`
			: rule === "typescript(no-floating-promises)"
				? "vitest.config.ts"
				: `src/nested/${index}.ts`;
		write(file, source);
		return { file, rule };
	});
	const diagnostics = run("lint", 1).split("\n");
	for (const { file, rule } of fixtures) {
		assert.ok(
			diagnostics.some((line) => line.includes(`${file}:`) && line.includes(`[Error/${rule}]`)),
			`Missing ${rule} in ${file}\n${diagnostics.join("\n")}`,
		);
		rmSync(join(root, file));
	}

	// The four explicit exceptions in the original policy must remain legal.
	write(
		"src/allowed.ts",
		`import { readFile } from "fs";

export const read = { readFile }["readFile"];
export const control = /\\x01/;
export interface Empty {}
`,
	);
	for (const excluded of ["src/dist/ignored.ts", "test/node_modules/ignored.ts", "src/ignored.js"]) {
		write(excluded, "debugger;");
	}
	write("vitest.config.ts", "export const value = 1;\n");
	const file = "test/nested/format.ts";
	write(file, "export const value = 1;\n");
	run("lint", 0);

	write(
		file,
		'import { writeFile, readFile } from "node:fs";\n\nexport function files(){return [readFile,writeFile]}\n',
	);
	assert.ok(run("lint", 1).includes(file));
	write("src/fix.ts", 'import { Stats } from "node:fs";\nexport type Info = Stats;\nexport let value = 1;\n');
	run("lint:fix", 0);
	assert.equal(
		readFileSync(join(root, "src/fix.ts"), "utf8"),
		'import type { Stats } from "node:fs";\nexport type Info = Stats;\nexport const value = 1;\n',
	);
	assert.equal(
		readFileSync(join(root, file), "utf8"),
		'import { readFile, writeFile } from "node:fs";\n\nexport function files() {\n\treturn [readFile, writeFile];\n}\n',
	);
	run("lint", 0);
	process.stdout.write(`Lint policy: ${violations.length} violations, exceptions, scope and format checks passed.\n`);
} finally {
	rmSync(root, { recursive: true, force: true });
}
