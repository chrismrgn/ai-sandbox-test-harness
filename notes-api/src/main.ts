import { createApp } from "./server.ts";

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";

createApp().listen(port, host, () => {
  console.log(`notes-api listening on http://${host}:${port}`);
});
