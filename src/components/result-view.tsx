import {
	CheckIcon,
	CopyIcon,
	DownloadIcon,
	FileArchiveIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { RunResult } from "@/lib/core/types";
import { formatBytes } from "@/lib/ui/format";

type ResultViewProps = {
	result: RunResult;
	onReset: () => void;
};

type CopyState = "idle" | "copied" | "failed";

export function ResultView({ result, onReset }: ResultViewProps) {
	const downloadUrl = useObjectUrl(result.bytes);
	const [downloadFailed, setDownloadFailed] = useState(false);
	const [copyState, setCopyState] = useState<CopyState>("idle");
	const installCommand = `npm install --ignore-scripts ./packages/${result.filename}`;

	function download() {
		if (downloadUrl === null) return;

		setDownloadFailed(false);
		const link = document.createElement("a");
		try {
			link.href = downloadUrl;
			link.download = result.filename;
			link.rel = "noreferrer";
			document.body.append(link);
			link.click();
		} catch {
			setDownloadFailed(true);
		} finally {
			link.remove();
		}
	}

	async function copyCommand() {
		try {
			await navigator.clipboard.writeText(installCommand);
			setCopyState("copied");
		} catch {
			setCopyState("failed");
		}
	}

	return (
		<div className="flex flex-col gap-6">
			<div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border bg-muted/40 p-4">
				<FileArchiveIcon
					aria-hidden="true"
					className="size-8 shrink-0 text-muted-foreground"
				/>
				<div className="min-w-0 flex-1 basis-48">
					<p className="font-mono text-sm font-medium break-all">
						{result.filename}
					</p>
					<p className="text-sm text-muted-foreground">
						<span className="font-mono">
							{result.name}@{result.version}
						</span>{" "}
						· {formatBytes(result.bytes.byteLength)} · dependencies
						included
					</p>
				</div>
				<Button disabled={downloadUrl === null} onClick={download}>
					<DownloadIcon data-icon="inline-start" />
					Download bundle
				</Button>
			</div>

			{downloadFailed && (
				<Alert variant="destructive">
					<AlertTitle>
						<h3>Download could not start</h3>
					</AlertTitle>
					<AlertDescription>
						The download could not be started. Check your browser’s
						download settings and try again.
					</AlertDescription>
				</Alert>
			)}

			<section className="flex flex-col gap-3">
				<h3 className="text-sm font-medium">
					Install it on the offline machine
				</h3>
				<ol className="flex list-decimal flex-col gap-3 pl-5 text-sm marker:text-muted-foreground">
					<li>
						Copy the archive into a <code>packages</code> folder in
						your project.
					</li>
					<li>
						<div className="flex flex-col gap-2">
							<span>Run this in the project folder:</span>
							<div className="flex flex-col gap-2 sm:flex-row sm:items-start">
								<pre className="min-w-0 flex-1 rounded-lg border bg-muted/50 px-3 py-1.5 text-xs/5 break-all whitespace-pre-wrap">
									<code>{installCommand}</code>
								</pre>
								<Button
									variant="outline"
									className="self-start"
									onClick={copyCommand}
								>
									{copyState === "copied" ? (
										<CheckIcon data-icon="inline-start" />
									) : (
										<CopyIcon data-icon="inline-start" />
									)}
									Copy command
								</Button>
							</div>
							<p aria-live="polite" className="text-success">
								{copyState === "copied" && "Copied"}
							</p>
							{copyState === "failed" && (
								<p role="alert" className="text-destructive">
									Could not copy the command. Select it and
									copy manually.
								</p>
							)}
						</div>
					</li>
				</ol>
				<p className="text-xs text-muted-foreground">
					npm skips install scripts with this command. Packages with
					native binaries or postinstall steps may need extra
					preparation.
				</p>
			</section>

			<Button variant="outline" className="self-start" onClick={onReset}>
				Bundle another package
			</Button>
		</div>
	);
}

/** An object URL for the archive bytes, revoked when the bytes change. */
function useObjectUrl(bytes: Uint8Array): string | null {
	const [url, setUrl] = useState<string | null>(null);

	useEffect(() => {
		const next = URL.createObjectURL(
			new Blob([bytes as BlobPart], { type: "application/gzip" }),
		);
		setUrl(next);
		return () => {
			URL.revokeObjectURL(next);
			setUrl(null);
		};
	}, [bytes]);

	return url;
}
