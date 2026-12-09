import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/server.ts";

let server: Server;
let base: string;

beforeEach(async () => {
  server = createApp();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  base = `http://127.0.0.1:${port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("notes-api", () => {
  it("reports health", async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("creates, lists, fetches and deletes a note", async () => {
    const created = await fetch(`${base}/notes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "  first  ", body: "hello" }),
    });
    expect(created.status).toBe(201);
    const note = (await created.json()) as { id: string; title: string };
    expect(note.title).toBe("first");

    const list = (await (await fetch(`${base}/notes`)).json()) as unknown[];
    expect(list).toHaveLength(1);

    expect((await fetch(`${base}/notes/${note.id}`)).status).toBe(200);
    expect((await fetch(`${base}/notes/${note.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await fetch(`${base}/notes/${note.id}`)).status).toBe(404);
  });

  it("rejects a note without a title", async () => {
    const res = await fetch(`${base}/notes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: "no title" }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects malformed JSON", async () => {
    const res = await fetch(`${base}/notes`, { method: "POST", body: "{not json" });
    expect(res.status).toBe(400);
  });
});
