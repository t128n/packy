import { defineConfig } from "oxfmt";

// https://t128n.dev/writing/code-formatting-guidelines
export default defineConfig({
	printWidth: 80,

	useTabs: true,
	tabWidth: 4,

	semi: true,
	singleQuote: false,
	trailingComma: "all",

	sortImports: {},
	sortPackageJson: {},

	ignorePatterns: [
		"**/*.mdc",
		"content/**/*.md",
		"public/coi-serviceworker.js",
		"src/components/ui/**",
		// Written by `shadcn add t128n/design/t128n`; formatting it makes the next add duplicate rules.
		"src/index.css",
	],
});
