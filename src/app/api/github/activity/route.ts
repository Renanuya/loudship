import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getActivity } from "@/lib/github";
import { errorKind, log } from "@/lib/log";
import { COOKIES, sampleData } from "@/lib/oauth";
import sampleActivity from "@/sample/activity.json";

export const runtime = "nodejs";

export async function GET() {
  if (sampleData()) return NextResponse.json({ items: sampleActivity, failedParts: [] });

  const c = await cookies();
  const token = c.get(COOKIES.ghToken)?.value;
  if (!token) {
    return NextResponse.json({ error: "not_connected" }, { status: 401 });
  }

  const started = Date.now();
  try {
    const feed = await getActivity(token);
    log("info", "github_activity", { items: feed.items.length, ms: Date.now() - started });
    return NextResponse.json(feed);
  } catch (e) {
    log("error", "github_activity_failed", { reason: errorKind(e), ms: Date.now() - started });
    return NextResponse.json(
      { error: "github_error", message: "Couldn't load your GitHub work. Refresh, or connect again." },
      { status: 502 },
    );
  }
}
