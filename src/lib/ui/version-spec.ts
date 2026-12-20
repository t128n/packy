import { maxSatisfying, valid, validRange } from "semver";

import type { RegistryPackument } from "@/lib/npm-registry";

/** The version the user wants: a published version or tag, or free text. */
export type VersionChoice = { spec: string; custom: boolean };

export const DEFAULT_VERSION_CHOICE: VersionChoice = {
	spec: "latest",
	custom: false,
};

const FORBIDDEN_SPEC =
	/^(?:file:|link:|workspace:|git\+|https?:|npm:)|[/\\]|^\./i;
const NEWLINE = /[\r\n]/;

/** The published version a spec names directly, or "" when npm must resolve it. */
export function resolveVersion(
	spec: string,
	packument: RegistryPackument,
): string {
	if (!spec) return "";
	if (Object.hasOwn(packument.versions, spec)) return spec;
	const tagged = packument["dist-tags"][spec];
	return tagged && Object.hasOwn(packument.versions, tagged) ? tagged : "";
}

/** Why a free-text spec cannot be built, or "" when it can. */
export function validateSpec(
	value: string,
	packument: RegistryPackument,
): string {
	if (!value) return "Enter an exact version, a semver range, or a dist-tag.";
	if (value.length > 128)
		return "Version specs must be 128 characters or fewer.";
	if (FORBIDDEN_SPEC.test(value))
		return "Use a registry version, range, or tag. File, git, URL, and local path specs are not supported.";
	if (NEWLINE.test(value)) return "Version specs must be a single line.";
	const exact = valid(value);
	if (exact && !Object.hasOwn(packument.versions, exact))
		return `Version ${value} is not published. Choose a published version or range.`;
	if (!validRange(value) && !Object.hasOwn(packument["dist-tags"], value))
		return `“${value}” is not a valid range or a published tag.`;
	if (
		validRange(value) &&
		!maxSatisfying(Object.keys(packument.versions), value)
	)
		return `No published version matches ${value}. Try another range.`;
	return "";
}
