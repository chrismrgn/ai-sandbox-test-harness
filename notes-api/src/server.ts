import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { NoteStore } from "./store.ts";

const MAX_BODY_BYTES = 64 * 1024;

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = payload === undefined ? "" : JSON.stringify(payload);
  res.writeHead(status, { "content-type": "application/json" });
  res.end(body);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("body too large");
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

export function createApp(store = new NoteStore()): Server {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean);

    try {
      if (req.method === "GET" && url.pathname === "/health") {
        return sendJson(res, 200, { status: "ok" });
      }

      if (parts[0] === "notes" && parts.length === 1) {
        if (req.method === "GET") return sendJson(res, 200, store.list());
        if (req.method === "POST") {
          const input = (await readJson(req)) as { title?: unknown; body?: unknown };
          if (typeof input.title !== "string" || input.title.trim() === "") {
            return sendJson(res, 400, { error: "title is required" });
          }
          const body = typeof input.body === "string" ? input.body : undefined;
          return sendJson(res, 201, store.create({ title: input.title.trim(), body }));
        }
      }

      if (parts[0] === "notes" && parts.length === 2) {
        const id = parts[1]!;
        if (req.method === "GET") {
          const note = store.get(id);
          return note ? sendJson(res, 200, note) : sendJson(res, 404, { error: "not found" });
        }
        if (req.method === "DELETE") {
          return store.delete(id)
            ? sendJson(res, 204, undefined)
            : sendJson(res, 404, { error: "not found" });
        }
      }

      return sendJson(res, 404, { error: "not found" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "bad request";
      return sendJson(res, 400, { error: message });
    }
  });
}
