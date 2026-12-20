import { PackageIcon } from "lucide-react";
import { useRef, useState } from "react";

import { FlowStep, type StepStatus } from "@/components/flow-step";
import { PackageSearch } from "@/components/package-search";
import { ResultView } from "@/components/result-view";
import { RunView, type RunFailure } from "@/components/run-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { VersionForm } from "@/components/version-form";
import { isRunError } from "@/lib/core/errors";
import { createLogBuffer } from "@/lib/core/log";
import { runBundle } from "@/lib/core/run";
import type { PackageReference, RunResult, RunStage } from "@/lib/core/types";
import type { RegistryPackument } from "@/lib/npm-registry";
import { createWebContainerRuntime } from "@/lib/runtime/webcontainer";
import { useFocusAfterRender } from "@/lib/ui/use-focus-after-render";
import {
	DEFAULT_VERSION_CHOICE,
	resolveVersion,
	type VersionChoice,
} from "@/lib/ui/version-spec";

type Workflow =
	| { phase: "idle" }
	| {
			phase: "running";
			reference: PackageReference;
			stage: RunStage | null;
			log: string;
	  }
	| {
			phase: "error";
			reference: PackageReference;
			failure: RunFailure;
			log: string;
	  }
	| { phase: "done"; result: RunResult };

type StepNumber = 1 | 2 | 3 | 4;

const STEPS = [
	{
		number: 1,
		id: "step-package",
		title: "Choose a package",
		description: "Search the npm registry.",
	},
	{
		number: 2,
		id: "step-version",
		title: "Pick a version",
		description: "A published version, a dist-tag, or a semver range.",
	},
	{
		number: 3,
		id: "step-build",
		title: "Build the bundle",
		description: "npm installs the package and packs it, all in this tab.",
	},
	{
		number: 4,
		id: "step-install",
		title: "Download and install offline",
		description:
			"Download one archive and install it without registry access.",
	},
] as const satisfies readonly {
	number: StepNumber;
	id: string;
	title: string;
	description: string;
}[];

/** Each step's panel carries this id, so focus can find the open step. */
const STEP_IDS = {
	package: STEPS[0].id,
	version: STEPS[1].id,
	build: STEPS[2].id,
	install: STEPS[3].id,
} as const;

const STAGE_LABELS: Record<RunStage, string> = {
	prepare: "Setting up a workspace",
	install: "Installing dependencies",
	patch: "Marking dependencies for bundling",
	pack: "Packing the archive",
	capture: "Reading the archive",
};

const runtime = createWebContainerRuntime();
const crossOriginIsolated = Boolean(globalThis.crossOriginIsolated);

function describeStatus(workflow: Workflow): string {
	switch (workflow.phase) {
		case "idle":
			return "";
		case "running":
			return workflow.stage
				? `${STAGE_LABELS[workflow.stage]}.`
				: "Starting the build.";
		case "error":
			return `Build failed while ${STAGE_LABELS[workflow.failure.stage].toLowerCase()}.`;
		case "done":
			return `Bundle ready: ${workflow.result.name}@${workflow.result.version}.`;
	}
}

export default function App() {
	const [packument, setPackument] = useState<RegistryPackument | null>(null);
	const [choice, setChoice] = useState<VersionChoice>(DEFAULT_VERSION_CHOICE);
	const [workflow, setWorkflow] = useState<Workflow>({ phase: "idle" });
	// State updates lag a double click, so the guard lives in a ref.
	const running = useRef(false);
	const focusAfterRender = useFocusAfterRender();

	const isRunning = workflow.phase === "running";
	const activeStep: StepNumber = !packument
		? 1
		: workflow.phase === "idle"
			? 2
			: workflow.phase === "done"
				? 4
				: 3;

	function statusOf(step: StepNumber): StepStatus {
		if (step < activeStep) return "done";
		if (step > activeStep) return "upcoming";
		return workflow.phase === "error" ? "failed" : "active";
	}

	/** Focus the step's first field, or the step itself. */
	function focusStep(id: string) {
		focusAfterRender(() => {
			const step = document.getElementById(id);
			return step?.querySelector<HTMLElement>("input, select") ?? step;
		});
	}

	function selectPackage(next: RegistryPackument) {
		setPackument(next);
		setChoice(DEFAULT_VERSION_CHOICE);
		focusStep(STEP_IDS.version);
	}

	function changePackage() {
		setPackument(null);
		setChoice(DEFAULT_VERSION_CHOICE);
		setWorkflow({ phase: "idle" });
		focusStep(STEP_IDS.package);
	}

	function changeVersion() {
		setWorkflow({ phase: "idle" });
		focusStep(STEP_IDS.version);
	}

	function changeChoice(next: VersionChoice) {
		if (next.custom !== choice.custom) focusStep(STEP_IDS.version);
		setChoice(next);
	}

	async function build(reference: PackageReference) {
		if (running.current) return;
		running.current = true;

		setWorkflow({ phase: "running", reference, stage: null, log: "" });
		focusStep(STEP_IDS.build);

		const liveLog = createLogBuffer();
		let logFrame: number | null = null;
		const updateRunning = (
			update: (
				state: Extract<Workflow, { phase: "running" }>,
			) => Workflow,
		) =>
			setWorkflow((current) =>
				current.phase === "running" ? update(current) : current,
			);

		try {
			const result = await runBundle({
				runtime,
				reference,
				onStage: (stage) =>
					updateRunning((current) => ({ ...current, stage })),
				onLog(chunk) {
					liveLog.appendSanitized(chunk);
					logFrame ??= requestAnimationFrame(() => {
						logFrame = null;
						updateRunning((current) => ({
							...current,
							log: liveLog.text(),
						}));
					});
				},
			});
			setWorkflow({ phase: "done", result });
			focusStep(STEP_IDS.install);
		} catch (cause) {
			setWorkflow({
				phase: "error",
				reference,
				...(isRunError(cause)
					? {
							failure: {
								stage: cause.stage,
								message: cause.message,
								exitCode: cause.exitCode,
							},
							log: cause.log ?? liveLog.text(),
						}
					: {
							failure: {
								stage: "prepare",
								message:
									cause instanceof Error
										? cause.message
										: String(cause),
							},
							log: liveLog.text(),
						}),
			});
			focusStep(STEP_IDS.build);
		} finally {
			if (logFrame !== null) cancelAnimationFrame(logFrame);
			running.current = false;
		}
	}

	const chosenSpec = choice.spec.trim();
	const resolved = packument ? resolveVersion(chosenSpec, packument) : "";
	const step = STEPS[activeStep - 1];
	const panelTitle = workflow.phase === "error" ? "Build failed" : step.title;

	const summaries: Record<StepNumber, React.ReactNode> = {
		1: packument && (
			<p className="truncate text-xs">
				<span className="font-mono">{packument.name}</span>
				{packument.description && (
					<span className="text-muted-foreground">
						{" — "}
						{packument.description}
					</span>
				)}
			</p>
		),
		2: (
			<p className="font-mono text-xs">
				{chosenSpec}
				{resolved && resolved !== chosenSpec && (
					<span className="text-muted-foreground">
						{" → "}
						{resolved}
					</span>
				)}
			</p>
		),
		3: (
			<p className="text-xs text-muted-foreground">
				Installed and packed with npm.
			</p>
		),
		4: null,
	};

	const actions: Partial<Record<StepNumber, React.ReactNode>> = {
		1: (
			<Button
				variant="ghost"
				size="xs"
				aria-label="Change package"
				disabled={isRunning}
				onClick={changePackage}
			>
				Change
			</Button>
		),
		2: (
			<Button
				variant="ghost"
				size="xs"
				aria-label="Change version"
				disabled={isRunning}
				onClick={changeVersion}
			>
				Change
			</Button>
		),
	};

	return (
		<div className="mx-auto grid min-h-svh max-w-6xl grid-rows-[auto_auto_1fr_auto] gap-x-12 px-4 sm:px-6 lg:h-svh lg:grid-cols-[20rem_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)_auto]">
			<a
				href="#main"
				className="sr-only rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:ring-3 focus:ring-ring/50"
			>
				Skip to main content
			</a>

			<header className="flex items-center justify-between py-4 lg:col-span-2">
				<a
					href="/"
					className="flex items-center gap-2 font-semibold tracking-tight"
				>
					<span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
						<PackageIcon aria-hidden="true" className="size-4" />
					</span>
					packy
				</a>
				<nav aria-label="Main">
					<a
						href="https://github.com/t128n/packy"
						target="_blank"
						rel="noreferrer"
						className={buttonVariants({
							variant: "ghost",
							size: "sm",
						})}
					>
						GitHub
					</a>
				</nav>
			</header>

			<aside className="flex flex-col gap-6 pt-4 pb-6 lg:overflow-y-auto">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight text-balance">
						Bundle an npm package for offline installs
					</h1>
					<p className="mt-2 text-sm text-muted-foreground text-pretty">
						packy installs a package with npm, right in your
						browser, and packs it with every dependency into one{" "}
						<code>.tgz</code> file. Copy that file to a machine
						without registry access and install it there.
					</p>
				</div>

				<ol aria-label="Bundle steps">
					{STEPS.map((item) => (
						<FlowStep
							key={item.number}
							number={item.number}
							title={item.title}
							status={statusOf(item.number)}
							description={item.description}
							summary={summaries[item.number]}
							action={actions[item.number]}
						/>
					))}
				</ol>
			</aside>

			<main
				id="main"
				tabIndex={-1}
				className="flex flex-col gap-4 pt-4 pb-6 outline-none lg:row-span-2 lg:overflow-y-auto"
			>
				<div className="sr-only" aria-live="polite" aria-atomic="true">
					{describeStatus(workflow)}
				</div>

				{!crossOriginIsolated && (
					<Alert className="border-warning/40 text-warning">
						<AlertTitle>
							<h2>Cross-origin isolation is not active yet</h2>
						</AlertTitle>
						<AlertDescription className="text-warning/90">
							packy needs cross-origin isolation to run
							WebContainers. If this message stays after a reload,
							serve the site with COOP and COEP headers or check
							that the service worker is allowed to load.
						</AlertDescription>
					</Alert>
				)}

				<section
					id={step.id}
					tabIndex={-1}
					aria-labelledby="step-title"
					className="rounded-xl border bg-card p-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-6"
				>
					<p className="text-xs text-muted-foreground tabular-nums">
						Step {step.number} of {STEPS.length}
					</p>
					<h2
						id="step-title"
						className="mt-1 text-lg font-semibold tracking-tight"
					>
						{panelTitle}
					</h2>
					<p className="text-sm text-muted-foreground">
						{step.description}
					</p>

					<div className="mt-5">
						{activeStep === 1 && (
							<PackageSearch
								disabled={!crossOriginIsolated}
								onSelect={selectPackage}
							/>
						)}
						{activeStep === 2 && packument && (
							<VersionForm
								packument={packument}
								choice={choice}
								disabled={!crossOriginIsolated}
								onChoiceChange={changeChoice}
								onBuild={(versionSpec) =>
									void build({
										name: packument.name,
										versionSpec,
									})
								}
							/>
						)}
						{(workflow.phase === "running" ||
							workflow.phase === "error") && (
							<RunView
								stage={
									workflow.phase === "running"
										? workflow.stage
										: null
								}
								log={workflow.log}
								failure={
									workflow.phase === "error"
										? workflow.failure
										: null
								}
								onRetry={() => void build(workflow.reference)}
								onChangeVersion={changeVersion}
							/>
						)}
						{workflow.phase === "done" && (
							<ResultView
								result={workflow.result}
								onReset={changePackage}
							/>
						)}
					</div>
				</section>
			</main>

			<footer className="flex items-center justify-between border-t py-4 text-xs text-muted-foreground lg:col-start-1">
				<span>© 2026 Torben Haack</span>
				<a
					href="https://t128n.dev"
					target="_blank"
					rel="noreferrer"
					className="hover:text-foreground"
				>
					t128n.dev
				</a>
			</footer>
		</div>
	);
}
