import { NextResponse } from "next/server";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^[a-z0-9-]+$/.test(id)) {
    return NextResponse.json({ error: "Invalid server id" }, { status: 400 });
  }

  const agentUrl = (process.env.GAME_DOCK_AGENT_URL || "").replace(/\/+$/, "");
  const token = process.env.GAME_DOCK_AGENT_TOKEN || "";
  if (!agentUrl || !token) {
    return NextResponse.json({ ok: true, gameId: null });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${agentUrl}/api/servers/${id}/logs/stream`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      clearTimeout(timer);
      return NextResponse.json({ ok: true, gameId: null });
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    try {
      while (buf.length < 400_000) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        if (buf.includes("Started session with info:") && buf.includes("\n\n")) break;
        if (buf.includes("\n\n")) break;
      }
    } finally {
      clearTimeout(timer);
      controller.abort();
      await reader.cancel().catch(() => {});
    }

    const matches = Array.from(buf.matchAll(/Started session with info:\s*([A-Za-z0-9]{8,40})/g));
    const latest = matches.length > 0 ? matches[matches.length - 1][1] : null;
    return NextResponse.json({ ok: true, gameId: latest });
  } catch {
    return NextResponse.json({ ok: true, gameId: null });
  }
}
