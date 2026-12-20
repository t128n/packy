import { cn } from "cn";
import { CheckIcon, XIcon } from "lucide-react";

export type StepStatus = "upcoming" | "active" | "done" | "failed";

type FlowStepProps = {
	number: number;
	title: string;
	status: StepStatus;
	/** What the step does; shown until the step is done. */
	description: string;
	/** What the user chose; replaces the description once the step is done. */
	summary?: React.ReactNode;
	/** Shown next to the title once the step is done. */
	action?: React.ReactNode;
};

/** One entry of the step overview. The open step renders in the main panel. */
export function FlowStep({
	number,
	title,
	status,
	description,
	summary,
	action,
}: FlowStepProps) {
	const open = status === "active" || status === "failed";

	return (
		<li
			aria-current={open ? "step" : undefined}
			className="group/step relative flex gap-3 pb-5 last:pb-0"
		>
			<span
				aria-hidden="true"
				className="absolute top-8 bottom-0.5 left-3.5 w-px -translate-x-1/2 bg-border group-last/step:hidden"
			/>
			<StepMarker number={number} status={status} />
			<div className="min-w-0 flex-1">
				<div className="flex min-h-7 items-center justify-between gap-2">
					<span
						className={cn(
							"text-sm font-medium",
							status === "upcoming" && "text-muted-foreground",
						)}
					>
						{title}
					</span>
					{status === "done" && action}
				</div>
				{status === "done" ? (
					summary
				) : (
					<p
						className={cn(
							"text-xs text-muted-foreground",
							status === "upcoming" && "hidden sm:block",
						)}
					>
						{description}
					</p>
				)}
			</div>
		</li>
	);
}

function StepMarker({
	number,
	status,
}: {
	number: number;
	status: StepStatus;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"relative flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums",
				status === "upcoming" && "text-muted-foreground",
				status === "active" && "border-primary bg-background",
				status === "done" &&
					"border-primary bg-primary text-primary-foreground",
				status === "failed" &&
					"border-destructive bg-destructive/10 text-destructive",
			)}
		>
			{status === "done" ? (
				<CheckIcon className="size-3.5" />
			) : status === "failed" ? (
				<XIcon className="size-3.5" />
			) : (
				number
			)}
		</span>
	);
}
