import { describe, expect, test } from "bun:test";

import type { RegistryPackument } from "@/lib/npm-registry";

import { resolveVersion, validateSpec } from "./version-spec";

const packument = {
	name: "example",
	"dist-tags": { latest: "2.0.0", next: "3.0.0-beta.1" },
	versions: {
		"1.0.0": { name: "example", version: "1.0.0" },
		"2.0.0": { name: "example", version: "2.0.0" },
		"3.0.0-beta.1": { name: "example", version: "3.0.0-beta.1" },
	},
} as unknown as RegistryPackument;

describe("resolveVersion", () => {
	test("resolves versions and tags, leaves ranges to npm", () => {
		expect(resolveVersion("1.0.0", packument)).toBe("1.0.0");
		expect(resolveVersion("next", packument)).toBe("3.0.0-beta.1");
		expect(resolveVersion("^1.0.0", packument)).toBe("");
		expect(resolveVersion("", packument)).toBe("");
	});
});

describe("validateSpec", () => {
	test("accepts published versions, tags and satisfiable ranges", () => {
		for (const spec of [
			"1.0.0",
			"v1.0.0",
			"=2.0.0",
			"next",
			"^1.0.0",
			">=2",
		]) {
			expect(validateSpec(spec, packument)).toBe("");
		}
	});

	test("rejects unpublished, unknown and unsatisfiable specs", () => {
		expect(validateSpec("9.9.9", packument)).toContain("not published");
		expect(validateSpec("nightly", packument)).toContain(
			"not a valid range or a published tag",
		);
		expect(validateSpec("^9.0.0", packument)).toContain(
			"No published version matches",
		);
	});

	test("rejects non-registry and malformed specs", () => {
		for (const spec of [
			"file:../x",
			"git+https://x",
			"https://x.tgz",
			"npm:other@1",
			"./local",
			"a/b",
		]) {
			expect(validateSpec(spec, packument)).toContain(
				"File, git, URL, and local path",
			);
		}
		expect(validateSpec("", packument)).toContain("Enter an exact version");
		expect(validateSpec("1".repeat(129), packument)).toContain("128");
	});
});
