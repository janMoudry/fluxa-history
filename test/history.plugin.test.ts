import { Fluxa } from "@moudrey/fluxa-core";
import type { FluxaPlugin } from "@moudrey/fluxa-core";
import { describe, it, expect, vi } from "vitest";

import { createHistoryPlugin } from "../src";

type Events = {
	"call:start": { prospectId: string };
	"guidance:update": { text: string };
};

describe("createHistoryPlugin", () => {
	it("records local events after delivery", () => {
		const history = createHistoryPlugin<Events>();
		const bus = new Fluxa<Events>({
			context: { id: "ctx" },
			plugins: [history.plugin],
		});

		bus.emit("call:start", { prospectId: "p1" }, { id: "event-1" });

		expect(history.entries()).toHaveLength(1);
		expect(history.entries()[0]).toMatchObject({
			id: "event-1",
			event: "call:start",
			data: { prospectId: "p1" },
		});
	});

	it("records events delivered through emitLocal transport plugins", () => {
		const history = createHistoryPlugin<Events>();
		const remote: {
			emit?: (payload: Events["guidance:update"]) => void;
		} = {};
		const transport: FluxaPlugin<Events> = {
			setup(ctx) {
				remote.emit = (payload) => {
					ctx.emitLocal("guidance:update", payload, {
						id: "remote-1",
						timestamp: 1,
						path: ["remote", "ctx"],
					});
				};
			},
		};
		const bus = new Fluxa<Events>({
			context: { id: "ctx" },
			plugins: [transport, history.plugin],
		});
		const handler = vi.fn();
		bus.on("guidance:update", handler);

		if (!remote.emit) throw new Error("Missing remote emitter.");
		remote.emit({ text: "Ask about timeline" });

		expect(handler).toHaveBeenCalledTimes(1);
		expect(history.entries()).toHaveLength(1);
		expect(history.entries()[0]).toMatchObject({
			id: "remote-1",
			event: "guidance:update",
		});
	});

	it("deduplicates by meta id and respects the limit", () => {
		const history = createHistoryPlugin<Events>({ limit: 2 });
		const bus = new Fluxa<Events>({ plugins: [history.plugin] });

		bus.emit("call:start", { prospectId: "p1" }, { id: "same" });
		bus.emit("call:start", { prospectId: "p2" }, { id: "same" });
		bus.emit("call:start", { prospectId: "p3" }, { id: "next" });
		bus.emit("guidance:update", { text: "Next" }, { id: "last" });

		expect(history.entries().map((entry) => entry.id)).toEqual([
			"next",
			"last",
		]);
	});

	it("snapshots and restores entries", () => {
		const history = createHistoryPlugin<Events>();
		const bus = new Fluxa<Events>({ plugins: [history.plugin] });

		bus.emit("call:start", { prospectId: "p1" }, { id: "event-1" });
		const snapshot = history.snapshot();
		history.clear();
		expect(history.entries()).toHaveLength(0);

		history.restore(snapshot);

		expect(history.entries()).toHaveLength(1);
		expect(history.entries()[0].id).toBe("event-1");
	});

	it("replays locally by default without rebroadcasting", () => {
		const onEmit = vi.fn();
		const transport: FluxaPlugin<Events> = { onEmit };
		const history = createHistoryPlugin<Events>();
		const bus = new Fluxa<Events>({ plugins: [transport, history.plugin] });
		const handler = vi.fn();
		bus.on("call:start", handler);

		bus.emit("call:start", { prospectId: "p1" }, { id: "event-1" });
		onEmit.mockClear();
		handler.mockClear();

		history.replay();

		expect(handler).toHaveBeenCalledTimes(1);
		expect(onEmit).toHaveBeenCalledTimes(0);
		expect(handler.mock.calls[0][1]).toMatchObject({
			replayed: true,
			originalEventId: "event-1",
		});
		expect(history.entries()).toHaveLength(1);
	});

	it("can replay through broadcast mode", () => {
		const onEmit = vi.fn();
		const transport: FluxaPlugin<Events> = { onEmit };
		const history = createHistoryPlugin<Events>();
		const bus = new Fluxa<Events>({ plugins: [history.plugin, transport] });
		bus.emit("call:start", { prospectId: "p1" }, { id: "event-1" });
		onEmit.mockClear();

		history.replay({ mode: "broadcast", replayId: "replay-1" });

		expect(onEmit).toHaveBeenCalledTimes(1);
		expect(onEmit.mock.calls[0][2]).toMatchObject({
			replayed: true,
			replayId: "replay-1",
			originalEventId: "event-1",
		});
	});
});
