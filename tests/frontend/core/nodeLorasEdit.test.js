import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const { APP_MODULE, API_MODULE, STYLES_MODULE, REGISTRY_MODULE, ADAPTERS_MODULE, appMock, apiMock, registeredExtensions } =
  vi.hoisted(() => {
    const registeredExtensions = [];
    const appMock = {
      graph: null,
      registerExtension: (ext) => registeredExtensions.push(ext),
    };
    const apiMock = {
      clientId: "client-1",
      initialClientId: null,
      addEventListener: vi.fn(),
    };
    return {
      APP_MODULE: new URL("../../../scripts/app.js", import.meta.url).pathname,
      API_MODULE: new URL("../../../scripts/api.js", import.meta.url).pathname,
      STYLES_MODULE: new URL("../../../web/comfyui/lm_styles_loader.js", import.meta.url).pathname,
      REGISTRY_MODULE: new URL("../../../web/comfyui/workflow_registry.js", import.meta.url).pathname,
      ADAPTERS_MODULE: new URL("../../../web/comfyui/lora_node_adapters.js", import.meta.url).pathname,
      appMock,
      apiMock,
      registeredExtensions,
    };
  });

vi.mock(APP_MODULE, () => ({ app: appMock }));
vi.mock(API_MODULE, () => ({ api: apiMock }));
vi.mock(STYLES_MODULE, () => ({ ensureLmStyles: vi.fn() }));

const entry = (name, extra = {}) => ({ name, strength: 1, clipStrength: 1, active: true, expanded: false, ...extra });

describe("edit_lora widget update", () => {
  let widget;
  let send;

  beforeEach(async () => {
    widget = { name: "loras", value: [entry("a"), entry("b", { clipStrength: 0.5, expanded: true })], callback: vi.fn() };
    const node = { id: 1, widgets: [widget] };
    appMock.graph = { _nodes: [node], _subgraphs: new Map(), getNodeById: () => node, setDirtyCanvas: vi.fn() };
    await import(REGISTRY_MODULE);
    const registry = registeredExtensions.find((e) => e.name === "LoraManager.WorkflowRegistry");
    send = (value) => registry.applyWidgetUpdate({ id: 1, action: "edit_lora", value });
  });

  const state = () => widget.value.map((l) => [l.name, l.strength, l.clipStrength, l.active]);

  it("adds up strength steps and keeps a linked CLIP strength in step", () => {
    send({ name: "a", strengthStep: -0.05 });
    send({ name: "a", strengthStep: -0.05 });
    send({ name: "b", strengthStep: 0.05 });
    expect(state()).toEqual([["a", 0.9, 0.9, true], ["b", 1.05, 0.5, true]]);
  });

  it("unlinks CLIP strength when it is set on its own, down to zero", () => {
    send({ name: "a", clipStrength: 0 });
    send({ name: "a", strength: 0.4 });
    expect(state()[0]).toEqual(["a", 0.4, 0, true]);
    expect(widget.value[0].expanded).toBe(true);
  });

  it("changes, removes and restores every entry", () => {
    send({ all: true, active: false });
    expect(state().map((l) => l[3])).toEqual([false, false]);
    const restore = widget.value.map((lora, index) => ({ index, lora }));
    send({ all: true, remove: true });
    expect(widget.value).toEqual([]);
    send({ restore });
    expect(state().map((l) => l[0])).toEqual(["a", "b"]);
    expect(widget.callback).toHaveBeenCalledTimes(3);
  });

  it("restores one entry in place without duplicating it", () => {
    const first = widget.value[0];
    send({ name: "a", remove: true });
    send({ restore: [{ index: 0, lora: first }] });
    send({ restore: [{ index: 0, lora: first }] });
    expect(state().map((l) => l[0])).toEqual(["a", "b"]);
  });
});
