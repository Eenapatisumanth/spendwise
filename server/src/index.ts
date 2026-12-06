import { existsSync } from "node:fs";
import { resolve } from "node:path";
import express from "express";
import { createApp } from "./app.js";
import { openDb } from "./db.js";

const port = Number(process.env.PORT ?? 4000);
const app = createApp(openDb());

// in production, serve the built React app from the same origin
const clientDist = resolve(process.env.CLIENT_DIST ?? "../client/dist");
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(resolve(clientDist, "index.html")));
}

app.listen(port, () => {
  console.log(`SpendWise listening on http://localhost:${port}`);
});
