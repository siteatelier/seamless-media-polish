#!/usr/bin/env node
/**
 * FFmpeg social export: metadata strip + subtle grain + H.264 re-encode.
 * POST raw MP4 body → polished MP4 response.
 */
import http from "node:http";
import { execFile } from "node:child_process";
import { writeFile, readFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";

const exec = promisify(execFile);
const PORT = Number(process.env.PORT ?? 8080);
const SECRET = process.env.MEDIA_POLISH_SECRET ?? "";

async function polish(input) {
  const id = randomUUID();
  const inPath = `/tmp/${id}.in.mp4`;
  const outPath = `/tmp/${id}.out.mp4`;
  await writeFile(inPath, input);
  try {
    await exec("ffmpeg", [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      inPath,
      "-map_metadata",
      "-1",
      "-metadata",
      "encoder=",
      "-metadata:s:v:0",
      "handler_name=",
      "-metadata:s:a:0",
      "handler_name=",
      "-vf",
      "noise=alls=5:allf=t+u,eq=contrast=1.03:saturation=1.02",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-threads",
      "2",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      outPath,
    ], { timeout: 120_000 });
    return await readFile(outPath);
  } finally {
    await unlink(inPath).catch(() => {});
    await unlink(outPath).catch(() => {});
  }
}

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`).pathname;
  if (req.method === "GET" && path === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(404);
    res.end("POST video/mp4");
    return;
  }
  if (SECRET && req.headers["x-polish-secret"] !== SECRET) {
    res.writeHead(401);
    res.end("unauthorized");
    return;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  if (body.length < 100) {
    res.writeHead(400);
    res.end("empty");
    return;
  }
  try {
    const out = await polish(body);
    res.writeHead(200, { "Content-Type": "video/mp4" });
    res.end(out);
  } catch (e) {
    console.error(e);
    res.writeHead(500);
    res.end(String(e.message ?? e));
  }
});

server.listen(PORT, () => console.log(`media-polish :${PORT}`));
