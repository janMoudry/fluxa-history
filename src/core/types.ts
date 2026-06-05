import type {
	FluxaEventMap,
	FluxaEventMeta,
	FluxaPlugin,
} from "@moudrey/fluxa-core";

export type HistoryEntry<Events extends FluxaEventMap = FluxaEventMap> = {
	id: string;
	event: keyof Events;
	data: Events[keyof Events];
	meta: FluxaEventMeta;
	recordedAt: number;
	sequence: number;
};

export type HistorySnapshot<Events extends FluxaEventMap = FluxaEventMap> = {
	version: 1;
	createdAt: number;
	entries: HistoryEntry<Events>[];
};

export type HistoryFilter<Events extends FluxaEventMap = FluxaEventMap> = <
	K extends keyof Events,
>(
	event: K,
	data: Events[K],
	meta: FluxaEventMeta,
) => boolean;

export type HistoryReplayEntryFilter<
	Events extends FluxaEventMap = FluxaEventMap,
> = (entry: HistoryEntry<Events>) => boolean;

export type HistoryReplayMode = "local" | "broadcast";

export type HistoryReplayOptions<
	Events extends FluxaEventMap = FluxaEventMap,
> = {
	mode?: HistoryReplayMode;
	filter?: HistoryReplayEntryFilter<Events>;
	fromSequence?: number;
	toSequence?: number;
	includeReplayed?: boolean;
	replayId?: string;
};

export type HistoryRestoreOptions = {
	append?: boolean;
};

export type HistoryPluginOptions<
	Events extends FluxaEventMap = FluxaEventMap,
> = {
	limit?: number;
	filter?: HistoryFilter<Events>;
	dedupe?: boolean;
	recordReplays?: boolean;
	clone?: <T>(value: T) => T;
};

export type HistoryController<
	Events extends FluxaEventMap = FluxaEventMap,
> = {
	plugin: FluxaPlugin<Events>;
	entries(): HistoryEntry<Events>[];
	clear(): void;
	snapshot(): HistorySnapshot<Events>;
	restore(snapshot: HistorySnapshot<Events>, options?: HistoryRestoreOptions): void;
	replay(options?: HistoryReplayOptions<Events>): void;
};
