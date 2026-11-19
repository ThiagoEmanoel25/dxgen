import { beforeEach, describe, expect, it, vi } from "vitest";

const constructorCalls: Array<Record<string, unknown>> = [];
const invoke = vi.fn();

vi.mock("@langchain/openai", () => ({
  ChatOpenAI: class {
    constructor(options: Record<string, unknown>) {
      constructorCalls.push(options);
    }
    invoke = invoke;
  },
}));

const { __resetModelCache, invokeLLM } = await import("./client");

const temperatureRejection = new Error(
  "400 Unsupported value: 'temperature' does not support 0.3 with this model. Only the default (1) value is supported.",
);

beforeEach(() => {
  constructorCalls.length = 0;
  invoke.mockReset();
  __resetModelCache();
  process.env.OPENAI_API_KEY = "test-key";
});

describe("temperature fallback", () => {
  it("retries without temperature when the model refuses it", async () => {
    invoke.mockRejectedValueOnce(temperatureRejection).mockResolvedValueOnce("ok");

    const result = await invokeLLM({ prompt: [], model: "newest-model" });

    expect(result).toBe("ok");
    expect(constructorCalls).toHaveLength(2);
    expect(constructorCalls[0]).toHaveProperty("temperature", 0.3);
    // Rebuilt without it, rather than failing the whole generation.
    expect(constructorCalls[1]).not.toHaveProperty("temperature");
  });

  it("remembers the refusal so later calls skip the failed attempt", async () => {
    invoke.mockRejectedValueOnce(temperatureRejection).mockResolvedValue("ok");
    await invokeLLM({ prompt: [], model: "newest-model" });
    constructorCalls.length = 0;

    await invokeLLM({ prompt: [], model: "newest-model" });

    expect(invoke).toHaveBeenCalledTimes(3);
    expect(constructorCalls).toHaveLength(0);
  });

  it("does not swallow unrelated failures", async () => {
    invoke.mockRejectedValue(new Error("401 Incorrect API key provided"));

    await expect(invokeLLM({ prompt: [], model: "newest-model" })).rejects.toThrow(
      "401",
    );
    expect(constructorCalls).toHaveLength(1);
  });
});
