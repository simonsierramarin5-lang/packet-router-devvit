import express from "express";
import { context, createServer, getServerPort, reddit, redis } from "@devvit/web/server";
import {
  claimShareCommentSlot,
  getPlayerInit,
  recordDailyCompletion,
  sanitizeDateKey,
  sanitizeShareText
} from "./store.mjs";

const app = express();
app.use(express.json({ limit: "16kb" }));

async function resolveCurrentUsername() {
  try {
    const name = await reddit.getCurrentUsername();
    return name || "redditor";
  } catch {
    return "redditor";
  }
}

app.get("/api/init", async (req, res) => {
  try {
    const username = await resolveCurrentUsername();
    const dateKey = sanitizeDateKey(req.query.date);
    const data = await getPlayerInit(redis, username, dateKey);
    res.json(data);
  } catch (err) {
    console.error("[packet-router] /api/init error:", err);
    res.status(500).json({ error: "Failed to initialize daily state" });
  }
});

app.post("/api/complete", async (req, res) => {
  try {
    const username = await resolveCurrentUsername();
    const result = await recordDailyCompletion(redis, username, req.body);
    res.json(result);
  } catch (err) {
    console.error("[packet-router] /api/complete error:", err);
    res.status(500).json({ error: "Failed to record completion" });
  }
});

app.post("/api/share-comment", async (req, res) => {
  try {
    const { postId } = context;
    const username = await resolveCurrentUsername();
    const dateKey = sanitizeDateKey(req.body?.dateKey);
    const shareText = sanitizeShareText(req.body?.shareText);

    if (!postId || !shareText) {
      return res.status(400).json({ ok: false, error: "Missing post context or valid grid" });
    }

    const slot = await claimShareCommentSlot(redis, username, dateKey, postId);
    if (!slot.allowed) {
      return res.json({ ok: true, alreadyPosted: true });
    }

    const comment = await reddit.submitComment({
      id: postId,
      text: shareText,
      runAs: "USER"
    });

    res.json({ ok: true, commentId: comment.id });
  } catch (err) {
    console.error("[packet-router] /api/share-comment error:", err);
    res.status(500).json({ ok: false, error: "Could not post comment" });
  }
});

async function createDailyCircuitPost() {
  const { subredditName } = context;
  if (!subredditName) {
    throw new Error("subredditName is required in Devvit context");
  }
  const today = new Date().toISOString().slice(0, 10);
  return reddit.submitCustomPost({
    subredditName,
    title: `🏎️ HYPER DRIFT 3D — Daily WebGL Hover-Racer (${today})`,
    entry: "default"
  });
}

app.post("/internal/on-app-install", async (_req, res) => {
  try {
    const post = await createDailyCircuitPost();
    res.json({
      status: "success",
      message: `Created PACKET ROUTER post ${post.id} in r/${context.subredditName}`
    });
  } catch (err) {
    console.error("[packet-router] /internal/on-app-install error:", err);
    res.status(500).json({ status: "error", message: "Failed to create initial post" });
  }
});

app.post("/internal/menu/post-create", async (_req, res) => {
  try {
    const post = await createDailyCircuitPost();
    res.json({
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id.replace(/^t3_/, "")}`,
      showToast: "PACKET ROUTER daily post published!"
    });
  } catch (err) {
    console.error("[packet-router] /internal/menu/post-create error:", err);
    res.status(500).json({ showToast: "Failed to publish PACKET ROUTER post." });
  }
});

const server = createServer(app);
server.on("error", (err) => console.error("[packet-router] server error:", err));
server.listen(getServerPort());
