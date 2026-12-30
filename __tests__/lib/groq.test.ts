import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  sanitizeAiErrorMessage,
  convertHistoryToGroqMessages,
  executeGroqChatWithTools,
  executeGroqJson,
} from "@/lib/integrations/groq";

describe("sanitizeAiErrorMessage", () => {
  it("maps known error categories to user-friendly messages", () => {
    expect(sanitizeAiErrorMessage(new Error("503 Service Unavailable"))).toContain("high demand");
    expect(sanitizeAiErrorMessage(new Error("429 Too Many Requests"))).toContain("quota");
    expect(sanitizeAiErrorMessage("Please wait a minute before retrying")).toContain("wait a minute");
    expect(sanitizeAiErrorMessage(new Error("model_not_found"))).toContain("unavailable");
    expect(sanitizeAiErrorMessage(new Error("fetch failed ECONNREFUSED"))).toContain("Network connection");
    expect(sanitizeAiErrorMessage(new Error("unexpected"))).toContain("temporary issue");
  });
});

describe("convertHistoryToGroqMessages", () => {
  it("maps roles, truncates long text, and includes system instruction", () => {
    const longText = "a".repeat(1600);
    const msgs = convertHistoryToGroqMessages(
      [
        { role: "model", parts: [{ text: longText }] },
        { role: "user", content: "hi" },
      ],
      "next question",
      "You are helpful"
    );

    expect(msgs[0]).toEqual({ role: "system", content: "You are helpful" });
    expect(msgs[1].role).toBe("assistant");
    expect(msgs[1].content.endsWith("...")).toBe(true);
    expect(msgs[2]).toEqual({ role: "user", content: "hi" });
    expect(msgs[3]).toEqual({ role: "user", content: "next question" });
  });
});

describe("executeGroqChatWithTools & executeGroqJson", () => {
  const origKey = process.env.GROQ_API_KEY;

  beforeEach(() => {
    process.env.GROQ_API_KEY = "test-groq-key";
  });

  afterEach(() => {
    process.env.GROQ_API_KEY = origKey;
    vi.restoreAllMocks();
  });

  it("throws when GROQ_API_KEY is missing", async () => {
    delete process.env.GROQ_API_KEY;
    await expect(
      executeGroqChatWithTools({ messages: [], tools: [], executeTool: vi.fn() })
    ).rejects.toThrow(/GROQ_API_KEY/);
    await expect(executeGroqJson("hi")).rejects.toThrow(/GROQ_API_KEY/);
  });

  it("executes tool calls, strips null args, and returns final text", async () => {
    const executeTool = vi.fn().mockResolvedValue({ count: 2 });
    const fetchSpy = vi
      .spyOn(global, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: "assistant",
                  tool_calls: [{ id: "tc1", function: { name: "get_items", arguments: '{"a":1,"b":null}' } }],
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { role: "assistant", content: "Done!" } }] }),
          { status: 200 }
        )
      );

    const out = await executeGroqChatWithTools({
      messages: [{ role: "user", content: "list" }],
      tools: [{ type: "function", function: { name: "get_items" } }],
      executeTool,
    });

    expect(out).toBe("Done!");
    expect(executeTool).toHaveBeenCalledWith("get_items", { a: 1 });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("falls back across models and parses JSON responses", async () => {
    vi.spyOn(global, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "overloaded" } }), { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { content: '```json\n{"ok":true}\n```' } }] }),
          { status: 200 }
        )
      );

    const parsed = await executeGroqJson("return ok", "sys");
    expect(parsed).toEqual({ ok: true });
  });

  it("bails immediately on non-retryable 4xx errors without falling back across models", async () => {
    const fetchSpy = vi
      .spyOn(global, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "bad request" } }), { status: 400 }));

    await expect(
      executeGroqChatWithTools({ messages: [{ role: "user", content: "hi" }], tools: [], executeTool: vi.fn() })
    ).rejects.toThrow("bad request");
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    fetchSpy.mockClear();
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: "unauthorized" } }), { status: 401 })
    );
    await expect(executeGroqJson("hi")).rejects.toThrow("unauthorized");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
