import type {
	FluxaDispatchFn,
	FluxaEmitFn,
	FluxaEventMap,
	FluxaEventMeta,
} from "@moudrey/fluxa-core";

import type {
	HistoryController,
	HistoryEntry,
	HistoryPluginOptions,
	HistoryReplayOptions,
} from "./types";
import { cloneValue } from "./utils/clone";
import { createReplayId } from "./utils/id";

export function createHistoryPlugin<
	Events extends FluxaEventMap = FluxaEventMap,
>(options: HistoryPluginOptions<Events> = {}): HistoryController<Events> {
	const limit = options.limit ?? 500;
	const dedupe = options.dedupe ?? true;
	const recordReplays = options.recordReplays ?? false;
	const clone = options.clone ?? cloneValue;

	let entries: HistoryEntry<Events>[] = [];
	let seenIds = new Set<string>();
	let sequence = 0;
	let contextId = "";
	let emitLocal: FluxaEmitFn<Events> | null = null;
	let emit: FluxaDispatchFn<Events> | null = null;

	function rebuildSeenIds() {
		seenIds = new Set(entries.map((entry) => entry.id));
	}

	function trim() {
		while (entries.length > limit) {
			entries.shift();
		}
		rebuildSeenIds();
	}

	function record<K extends keyof Events>(
		event: K,
		data: Events[K],
		meta: FluxaEventMeta,
	) {
		if (!recordReplays && meta.replayed === true) return;
		if (options.filter && !options.filter(event, data, meta)) return;
		if (dedupe && seenIds.has(meta.id)) return;

		const entry: HistoryEntry<Events> = {
			id: meta.id,
			event,
			data: clone(data) as Events[keyof Events],
			meta: clone(meta),
			recordedAt: Date.now(),
			sequence: sequence++,
		};

		entries.push(entry);
		seenIds.add(entry.id);
		trim();
	}

	function replay(options: HistoryReplayOptions<Events> = {}) {
		const mode = options.mode ?? "local";
		const dispatcher = mode === "broadcast" ? emit : emitLocal;
		if (!dispatcher) {
			throw new Error("History plugin is not attached to a Fluxa instance.");
		}

		const replayId = options.replayId ?? createReplayId();
		const selectedEntries = entries.filter((entry) => shouldReplay(entry, options));

		selectedEntries.forEach((entry, index) => {
			const meta = createReplayMeta(entry, replayId, index, contextId);
			dispatcher(
				entry.event,
				clone(entry.data) as Events[keyof Events],
				meta,
			);
		});
	}

	const controller: HistoryController<Events> = {
		plugin: {
			setup(ctx) {
				contextId = ctx.contextId;
				emitLocal = ctx.emitLocal;
				emit = ctx.emit ?? null;
			},
			onEvent(event, data, meta) {
				record(event, data, meta);
			},
			onDestroy() {
				emitLocal = null;
				emit = null;
			},
		},
		entries() {
			return clone(entries);
		},
		clear() {
			entries = [];
			seenIds.clear();
			sequence = 0;
		},
		snapshot() {
			return {
				version: 1,
				createdAt: Date.now(),
				entries: clone(entries),
			};
		},
		restore(snapshot, restoreOptions = {}) {
			const nextEntries = snapshot.entries.map((entry) => clone(entry));
			entries = restoreOptions.append ? [...entries, ...nextEntries] : nextEntries;
			sequence = getNextSequence(entries);
			trim();
		},
		replay,
	};

	return controller;
}

function shouldReplay<Events extends FluxaEventMap>(
	entry: HistoryEntry<Events>,
	options: HistoryReplayOptions<Events>,
) {
	if (!options.includeReplayed && entry.meta.replayed === true) return false;
	if (
		options.fromSequence !== undefined &&
		entry.sequence < options.fromSequence
	) {
		return false;
	}
	if (options.toSequence !== undefined && entry.sequence > options.toSequence) {
		return false;
	}
	if (options.filter && !options.filter(entry)) return false;
	return true;
}

function createReplayMeta<Events extends FluxaEventMap>(
	entry: HistoryEntry<Events>,
	replayId: string,
	replaySequence: number,
	contextId: string,
): FluxaEventMeta {
	return {
		...entry.meta,
		id: `${entry.id}:replay:${replayId}:${replaySequence}`,
		timestamp: Date.now(),
		path: contextId ? [contextId] : [],
		replayed: true,
		replayId,
		replaySequence,
		originalEventId: entry.id,
		originalTimestamp: entry.meta.timestamp,
	};
}

function getNextSequence<Events extends FluxaEventMap>(
	entries: HistoryEntry<Events>[],
) {
	const lastSequence = entries.reduce(
		(max, entry) => Math.max(max, entry.sequence),
		-1,
	);
	return lastSequence + 1;
}
