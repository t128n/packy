import { SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import {
	getPackument,
	RegistryError,
	searchPackages,
	type RegistryPackument,
	type RegistrySearchResult,
} from "@/lib/npm-registry";

const POPULAR_PACKAGES = [
	"react",
	"vue",
	"vite",
	"typescript",
	"zod",
	"lodash",
] as const;
const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_MIN_LENGTH = 3;
const WHITESPACE = /\s/;

type SearchState =
	| { status: "idle" }
	| { status: "loading" }
	| { status: "error"; message: string }
	| { status: "done"; results: RegistrySearchResult[] };

type LoadState =
	| { status: "idle" }
	| { status: "loading"; name: string }
	| { status: "error"; name: string; message: string };

/** Packuments are stable enough within one page session to cache. */
const packumentCache = new Map<string, RegistryPackument>();

async function loadPackument(name: string): Promise<RegistryPackument> {
	const cached = packumentCache.get(name);
	if (cached) return cached;

	const data = await getPackument(name);
	packumentCache.set(name, data);
	return data;
}

type PackageSearchProps = {
	disabled: boolean;
	onSelect: (packument: RegistryPackument) => void;
};

export function PackageSearch({ disabled, onSelect }: PackageSearchProps) {
	const [term, setTerm] = useState("");
	const [search, setSearch] = useState<SearchState>({ status: "idle" });
	const [attempt, setAttempt] = useState(0);
	const [load, setLoad] = useState<LoadState>({ status: "idle" });
	const loadRequest = useRef(0);
	const searchField = useRef<HTMLInputElement>(null);
	const resultsList = useRef<HTMLDivElement>(null);
	const trimmed = term.trim();
	const results = search.status === "done" ? search.results : [];
	const loading = load.status === "loading";

	useEffect(() => {
		if (!trimmed) return;

		let cancelled = false;
		const timer = setTimeout(() => {
			findPackages(trimmed).then(
				(found) => {
					if (!cancelled)
						setSearch({ status: "done", results: found });
				},
				(error: unknown) => {
					if (!cancelled)
						setSearch({
							status: "error",
							message: describeSearchError(trimmed, error),
						});
				},
			);
		}, SEARCH_DEBOUNCE_MS);

		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [trimmed, attempt]);

	function updateTerm(next: string) {
		setTerm(next);
		// Whitespace-only edits keep the same query, so no new search runs.
		if (next.trim() === trimmed) return;
		setSearch(next.trim() ? { status: "loading" } : { status: "idle" });
	}

	async function select(name: string) {
		const target = name.trim();
		if (!target || disabled) return;

		updateTerm("");
		// The clicked result or chip disappears, so keep focus on the field.
		searchField.current?.focus();
		const request = ++loadRequest.current;
		setLoad({ status: "loading", name: target });

		try {
			const packument = await loadPackument(target);
			if (request === loadRequest.current) onSelect(packument);
		} catch (error) {
			if (request !== loadRequest.current) return;
			setLoad({
				status: "error",
				name: target,
				message: describeLoadError(target, error),
			});
		}
	}

	function clearLoadError() {
		setLoad({ status: "idle" });
		searchField.current?.focus();
	}

	function retrySearch() {
		setSearch({ status: "loading" });
		setAttempt((count) => count + 1);
	}

	function resultButtons() {
		return [
			...(resultsList.current?.querySelectorAll<HTMLButtonElement>(
				"button[data-result]",
			) ?? []),
		];
	}

	function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
		if (event.key === "ArrowDown" && results.length > 0) {
			event.preventDefault();
			resultButtons()[0]?.focus();
		} else if (event.key === "Enter") {
			event.preventDefault();
			const first = results[0];
			if (first) void select(first.name);
			else if (trimmed && !WHITESPACE.test(trimmed)) void select(trimmed);
		} else if (event.key === "Escape") {
			updateTerm("");
		}
	}

	function handleResultKeyDown(event: React.KeyboardEvent, index: number) {
		const buttons = resultButtons();

		if (event.key === "ArrowDown") {
			event.preventDefault();
			buttons[Math.min(index + 1, buttons.length - 1)]?.focus();
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			(index === 0 ? searchField.current : buttons[index - 1])?.focus();
		} else if (event.key === "Escape") {
			event.preventDefault();
			searchField.current?.focus();
		}
	}

	return (
		<div className="flex flex-col gap-3">
			<Label htmlFor="package-search" className="sr-only">
				Package
			</Label>
			<div className="relative">
				<SearchIcon
					aria-hidden="true"
					className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					id="package-search"
					ref={searchField}
					type="search"
					className="h-10 pl-9 text-base md:text-sm"
					value={term}
					placeholder="Search npm, e.g. zod or @scope/name"
					autoComplete="off"
					spellCheck={false}
					aria-invalid={load.status === "error" || undefined}
					disabled={disabled}
					readOnly={loading}
					aria-busy={loading || undefined}
					onChange={(event) => updateTerm(event.target.value)}
					onKeyDown={handleSearchKeyDown}
				/>
			</div>

			{load.status === "loading" ? (
				<Pending>Loading {load.name}…</Pending>
			) : load.status === "error" ? (
				<>
					<Alert variant="destructive">
						<AlertDescription>{load.message}</AlertDescription>
					</Alert>
					<div className="flex flex-wrap gap-2">
						<Button
							variant="outline"
							onClick={() => void select(load.name)}
						>
							Retry
						</Button>
						<Button variant="outline" onClick={clearLoadError}>
							Choose another package
						</Button>
					</div>
				</>
			) : search.status === "loading" ? (
				<Pending>Searching npm…</Pending>
			) : search.status === "error" ? (
				<>
					<Alert variant="destructive">
						<AlertDescription>{search.message}</AlertDescription>
					</Alert>
					<Button
						variant="outline"
						className="self-start"
						onClick={retrySearch}
					>
						Retry
					</Button>
				</>
			) : results.length > 0 ? (
				<div
					ref={resultsList}
					role="group"
					aria-label="Package search results"
					className="flex max-h-80 flex-col divide-y overflow-y-auto rounded-lg border"
				>
					{results.map((item, index) => (
						<button
							key={item.name}
							type="button"
							data-result
							disabled={disabled}
							className="flex flex-col gap-0.5 px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted disabled:opacity-50"
							onClick={() => void select(item.name)}
							onKeyDown={(event) =>
								handleResultKeyDown(event, index)
							}
						>
							<span className="flex items-baseline gap-2">
								<span className="font-medium">{item.name}</span>
								{item.version && (
									<span className="font-mono text-xs text-muted-foreground">
										{item.version}
									</span>
								)}
							</span>
							{item.description && (
								<span className="line-clamp-1 text-muted-foreground">
									{item.description}
								</span>
							)}
						</button>
					))}
				</div>
			) : search.status === "done" ? (
				<p role="status" className="text-sm text-muted-foreground">
					{trimmed.length < SEARCH_MIN_LENGTH
						? `No package is named "${trimmed}". Type at least 3 characters to search npm.`
						: `No packages found for "${trimmed}". Check the spelling and try again.`}
				</p>
			) : null}

			{load.status === "idle" && !trimmed && (
				<div
					role="group"
					aria-label="Popular packages"
					className="flex flex-wrap items-center gap-1.5"
				>
					<span className="mr-1 text-sm text-muted-foreground">
						Try
					</span>
					{POPULAR_PACKAGES.map((name) => (
						<Button
							key={name}
							variant="outline"
							size="sm"
							className="font-mono"
							disabled={disabled}
							onClick={() => void select(name)}
						>
							{name}
						</Button>
					))}
				</div>
			)}
		</div>
	);
}

function Pending({ children }: { children: React.ReactNode }) {
	return (
		<p
			aria-live="polite"
			className="flex items-center gap-2 text-sm text-muted-foreground"
		>
			<Spinner aria-hidden="true" role={undefined} />
			{children}
		</p>
	);
}

/** Search npm; short or empty searches fall back to an exact-name lookup. */
async function findPackages(term: string): Promise<RegistrySearchResult[]> {
	if (term.length >= SEARCH_MIN_LENGTH) {
		const results = await searchPackages(term);
		if (results.length > 0) return results;
		const exact = await findExactPackument(term).catch(() => null);
		return exact ? [toSearchResult(exact)] : [];
	}

	const exact = await findExactPackument(term);
	return exact ? [toSearchResult(exact)] : [];
}

async function findExactPackument(
	term: string,
): Promise<RegistryPackument | null> {
	try {
		return await loadPackument(term);
	} catch (error) {
		if (error instanceof RegistryError && error.kind === "not-found") {
			return null;
		}
		throw error;
	}
}

function toSearchResult(packument: RegistryPackument): RegistrySearchResult {
	return {
		name: packument.name,
		version: packument["dist-tags"].latest,
		description: packument.description,
	};
}

function describeSearchError(term: string, error: unknown): string {
	if (error instanceof RegistryError) {
		if (error.kind === "invalid-response")
			return `npm returned an unexpected search response for "${term}". Try again in a moment.`;
		if (error.kind === "network")
			return `The npm registry could not be reached while searching for "${term}". Check your connection and try again.`;
	}
	const detail = error instanceof Error ? error.message : String(error);
	return `Searching npm for "${term}" failed: ${detail}`;
}

function describeLoadError(name: string, error: unknown): string {
	if (error instanceof RegistryError) {
		if (error.kind === "not-found")
			return `"${name}" was not found on the npm registry. Check the spelling or choose another package.`;
		if (error.kind === "invalid-response")
			return `npm returned an unexpected response for "${name}". Try again in a moment.`;
		return `The npm registry could not be reached while loading "${name}". Check your connection and try again.`;
	}
	const detail = error instanceof Error ? error.message : String(error);
	return `Loading "${name}" failed: ${detail}`;
}
