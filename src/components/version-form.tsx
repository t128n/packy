import { ArrowRightIcon, TriangleAlertIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	NativeSelect,
	NativeSelectOptGroup,
	NativeSelectOption,
} from "@/components/ui/native-select";
import {
	compareVersionsDesc,
	type RegistryPackument,
	type RegistryVersion,
} from "@/lib/npm-registry";
import { formatBytes } from "@/lib/ui/format";
import {
	resolveVersion,
	validateSpec,
	type VersionChoice,
} from "@/lib/ui/version-spec";

const MAX_VISIBLE_VERSIONS = 300;

type VersionFormProps = {
	packument: RegistryPackument;
	choice: VersionChoice;
	disabled: boolean;
	onChoiceChange: (choice: VersionChoice) => void;
	onBuild: (versionSpec: string) => void;
};

export function VersionForm({
	packument,
	choice,
	disabled,
	onChoiceChange,
	onBuild,
}: VersionFormProps) {
	const sortedVersions = Object.entries(packument.versions).toSorted(
		([left], [right]) => compareVersionsDesc(left, right),
	);
	const latestVersion =
		packument["dist-tags"].latest ?? sortedVersions[0]?.[0] ?? "";
	const tagOptions = Object.entries(packument["dist-tags"])
		.filter(([tag]) => !Object.hasOwn(packument.versions, tag))
		.toSorted(([left], [right]) =>
			left === "latest"
				? -1
				: right === "latest"
					? 1
					: left.localeCompare(right),
		);

	const spec = choice.custom ? choice.spec.trim() : choice.spec;
	const specError = choice.custom ? validateSpec(spec, packument) : "";
	const resolvedVersion = resolveVersion(spec, packument);
	const resolvedMeta = resolvedVersion
		? packument.versions[resolvedVersion]
		: undefined;
	const unpackedSize = resolvedMeta?.dist?.unpackedSize;
	const canBuild = !disabled && spec.length > 0 && !specError;
	const fieldId = choice.custom ? "custom-version" : "version-select";

	function describeVersion(version: string, meta: RegistryVersion): string {
		const parts: string[] = [];
		if (version === latestVersion) parts.push("latest");
		if (meta.deprecated) parts.push("deprecated");
		const size = meta.dist?.unpackedSize;
		if (size !== undefined) parts.push(formatBytes(size));
		return parts.join(" · ");
	}

	return (
		<form
			className="flex flex-col gap-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (canBuild) onBuild(spec);
			}}
		>
			<div className="flex flex-col gap-2">
				<Label htmlFor={fieldId}>
					{choice.custom ? "Version range or tag" : "Version"}
				</Label>
				<div className="flex flex-col gap-2 sm:flex-row">
					{choice.custom ? (
						<Input
							id="custom-version"
							className="min-w-0 flex-1 font-mono"
							value={choice.spec}
							placeholder="^18.0.0 or next"
							aria-invalid={Boolean(specError) || undefined}
							aria-describedby="version-hint"
							disabled={disabled}
							onChange={(event) =>
								onChoiceChange({
									spec: event.target.value,
									custom: true,
								})
							}
						/>
					) : (
						<NativeSelect
							id="version-select"
							className="w-full min-w-0 flex-1 font-mono"
							value={choice.spec}
							aria-describedby="version-hint"
							disabled={disabled}
							onChange={(event) =>
								onChoiceChange({
									spec: event.target.value,
									custom: false,
								})
							}
						>
							<NativeSelectOptGroup label="Dist-tags">
								{tagOptions.map(([tag, version]) => (
									<NativeSelectOption key={tag} value={tag}>
										{tag} → {version}
									</NativeSelectOption>
								))}
							</NativeSelectOptGroup>
							<NativeSelectOptGroup label="Versions">
								{sortedVersions
									.slice(0, MAX_VISIBLE_VERSIONS)
									.map(([version, meta]) => {
										const details = describeVersion(
											version,
											meta,
										);
										return (
											<NativeSelectOption
												key={version}
												value={version}
											>
												{version}
												{details ? ` — ${details}` : ""}
											</NativeSelectOption>
										);
									})}
							</NativeSelectOptGroup>
						</NativeSelect>
					)}
					<Button type="submit" disabled={!canBuild}>
						Build bundle
						<ArrowRightIcon data-icon="inline-end" />
					</Button>
				</div>

				{specError ? (
					<p
						id="version-hint"
						role="alert"
						className="text-sm text-destructive"
					>
						{specError}
					</p>
				) : (
					<p
						id="version-hint"
						className="text-sm text-muted-foreground"
					>
						{resolvedVersion ? (
							<>
								Resolves to{" "}
								<span className="font-mono text-foreground">
									{resolvedVersion}
								</span>
								{unpackedSize !== undefined &&
									` · ${formatBytes(unpackedSize)} unpacked`}
							</>
						) : (
							"npm picks the newest matching version during the build."
						)}
					</p>
				)}
				{!choice.custom &&
					sortedVersions.length > MAX_VISIBLE_VERSIONS && (
						<p className="text-xs text-muted-foreground">
							Showing the {MAX_VISIBLE_VERSIONS} newest versions.
							Use a range or tag for older versions.
						</p>
					)}
			</div>

			{resolvedMeta?.deprecated && (
				<Alert className="border-warning/40 text-warning">
					<TriangleAlertIcon />
					<AlertTitle>
						<h3>Deprecated version</h3>
					</AlertTitle>
					<AlertDescription className="text-warning/90">
						{resolvedMeta.deprecated}
					</AlertDescription>
				</Alert>
			)}

			<Button
				type="button"
				variant="link"
				size="sm"
				className="self-start px-0 text-muted-foreground"
				disabled={disabled}
				onClick={() =>
					onChoiceChange(
						choice.custom
							? { spec: "latest", custom: false }
							: { spec: choice.spec, custom: true },
					)
				}
			>
				{choice.custom
					? "Pick a published version instead"
					: "Use a version range or tag instead"}
			</Button>
		</form>
	);
}
