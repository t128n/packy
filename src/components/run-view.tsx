import { CheckIcon, ChevronRightIcon, CircleIcon, XIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { RunStage } from "@/lib/core/types";
import { describeFailure } from "@/lib/ui/failure";

export type RunFailure = {
	stage: RunStage;
	message: string;
	exitCode?: number;
};

type StageStatus = "waiting" | "active" | "done" | "failed";

const STAGES: { id: RunStage; label: string; operation: string }[] = [
	{
		id: "prepare",
		label: "Set up a clean workspace",
		operation: "Setting up a clean workspace…",
	},
	{
		id: "install",
		label: "Install the package and its dependencies",
		operation: "Installing dependencies with npm…",
	},
	{
		id: "patch",
		label: "Mark dependencies for bundling",
		operation: "Marking dependencies for bundling…",
	},
	{
		id: "pack",
		label: "Pack everything into one archive",
		operation: "Packing the archive…",
	},
	{
		id: "capture",
		label: "Read the archive",
		operation: "Reading the archive…",
	},
];

const STATUS_LABELS: Record<StageStatus, string> = {
	waiting: "Pending",
	active: "Running",
	done: "Complete",
	failed: "Failed",
};

function stageIndex(id: RunStage): number {
	return STAGES.findIndex((candidate) => candidate.id === id);
}

function statusFor(
	index: number,
	stage: RunStage | null,
	failure: RunFailure | null,
): StageStatus {
	const current = failure?.stage ?? stage;
	if (!current) return "waiting";

	const currentIndex = stageIndex(current);
	if (index < currentIndex) return "done";
	if (index > currentIndex) return "waiting";
	return failure ? "failed" : "active";
}

type RunViewProps = {
	stage: RunStage | null;
	log: string;
	failure: RunFailure | null;
	onRetry: () => void;
	onChangeVersion: () => void;
};

export function RunView({
	stage,
	log,
	failure,
	onRetry,
	onChangeVersion,
}: RunViewProps) {
	const guidance = failure ? describeFailure(failure, log) : null;
	const changeFirst = guidance?.action === "edit";
	const completed = stage ? stageIndex(stage) : 0;
	const operation = stage
		? STAGES[stageIndex(stage)]?.operation
		: "Starting the build…";

	return (
		<div className="flex flex-col gap-4">
			{!failure && (
				<div className="flex flex-col gap-2">
					<div className="flex items-baseline justify-between gap-3 text-sm">
						<span>{operation}</span>
						<span className="shrink-0 text-muted-foreground tabular-nums">
							{completed} of {STAGES.length}
						</span>
					</div>
					<Progress
						aria-label="Build progress"
						value={(completed / STAGES.length) * 100}
					/>
				</div>
			)}

			<ol className="flex flex-col gap-2 text-sm">
				{STAGES.map((item, index) => {
					const status = statusFor(index, stage, failure);
					return (
						<li key={item.id} className="flex items-center gap-2.5">
							<StageIcon status={status} />
							<span
								className={
									status === "waiting"
										? "text-muted-foreground"
										: status === "failed"
											? "text-destructive"
											: undefined
								}
							>
								{item.label}
							</span>
							<span className="sr-only">
								{STATUS_LABELS[status]}
							</span>
						</li>
					);
				})}
			</ol>

			{failure && guidance && (
				<>
					<Alert variant="destructive">
						<AlertDescription>
							<p>{guidance.message}</p>
							{failure.exitCode !== undefined && (
								<p className="text-xs text-muted-foreground">
									Exit code {failure.exitCode}
								</p>
							)}
						</AlertDescription>
					</Alert>
					<div className="flex flex-wrap gap-2">
						<Button
							variant={changeFirst ? "outline" : "default"}
							onClick={onRetry}
						>
							Retry
						</Button>
						<Button
							variant={changeFirst ? "default" : "outline"}
							onClick={onChangeVersion}
						>
							Change version
						</Button>
					</div>
				</>
			)}

			{log.trim().length > 0 && <NpmOutput log={log} />}
		</div>
	);
}

function StageIcon({ status }: { status: StageStatus }) {
	switch (status) {
		case "done":
			return (
				<CheckIcon aria-hidden="true" className="size-4 text-success" />
			);
		case "active":
			return <Spinner aria-hidden="true" role={undefined} />;
		case "failed":
			return (
				<XIcon aria-hidden="true" className="size-4 text-destructive" />
			);
		case "waiting":
			return (
				<CircleIcon
					aria-hidden="true"
					className="size-4 text-muted-foreground/50"
				/>
			);
	}
}

function NpmOutput({ log }: { log: string }) {
	return (
		<Collapsible>
			<CollapsibleTrigger className="group flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
				<ChevronRightIcon className="size-4 transition-transform group-data-panel-open:rotate-90" />
				npm output
			</CollapsibleTrigger>
			<CollapsibleContent>
				<pre className="mt-2 max-h-48 overflow-auto rounded-lg border bg-muted/50 p-3 text-xs/5 break-all whitespace-pre-wrap">
					{log}
				</pre>
			</CollapsibleContent>
		</Collapsible>
	);
}
