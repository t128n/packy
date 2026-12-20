import { useCallback, useEffect, useRef } from "react";

type FocusTarget = () => HTMLElement | null | undefined;

/** Focus an element once the next render has committed. */
export function useFocusAfterRender(): (target: FocusTarget) => void {
	const pending = useRef<FocusTarget | null>(null);

	useEffect(() => {
		const target = pending.current;
		if (target === null) return;
		pending.current = null;
		target()?.focus();
	});

	return useCallback((target: FocusTarget) => {
		pending.current = target;
	}, []);
}
