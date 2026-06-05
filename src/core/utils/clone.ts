export function cloneValue<T>(value: T): T {
	if (typeof structuredClone === "function") {
		try {
			return structuredClone(value);
		} catch {
			// Fall back to JSON for non-structured-cloneable values.
		}
	}

	try {
		return JSON.parse(JSON.stringify(value)) as T;
	} catch {
		return value;
	}
}
