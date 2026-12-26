import { afterEach, expect, it, vi } from "vitest";
import { getActivity } from "./github";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("keeps the rest of the feed when one part fails, and logs no private names", async () => {
  const repo = {
    full_name: "dev/secret-repo",
    name: "secret-repo",
    html_url: "https://github.com/dev/secret-repo",
    stargazers_count: 0,
    created_at: "2026-01-02T00:00:00Z",
  };
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/user")) return Response.json({ login: "dev", name: null, avatar_url: "" });
    if (url.includes("/user/repos")) return Response.json([repo]);
    if (url.includes("/search/issues")) return Response.json({ items: "not a list" });
    return new Response("", { status: 403 });
  });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  const { items, failedParts } = await getActivity("test-token");
  const lines = warn.mock.calls.map(([line]) => JSON.parse(line as string));

  expect(items.map((i) => i.id)).toEqual(["repo:dev/secret-repo"]);
  expect(failedParts).toEqual(["commits", "merged_prs", "releases"]);
  expect(lines.map((l) => `${l.part} ${l.reason}`).sort()).toEqual([
    "commits http_403",
    "merged_prs ZodError",
    "releases http_403",
  ]);
  expect(JSON.stringify(lines)).not.toMatch(/secret-repo|test-token|dev/);
});

it("asks GitHub for every part at once", async () => {
  let waiting = 0;
  let most = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/user")) return Response.json({ login: "dev", name: null, avatar_url: "" });
    most = Math.max(most, ++waiting);
    await new Promise((resolve) => setTimeout(resolve, 5));
    waiting--;
    return Response.json(url.includes("/search/issues") ? { items: [] } : []);
  });

  const { failedParts } = await getActivity("test-token");
  expect(failedParts).toEqual([]);

  expect(most).toBe(3); // Pull requests, projects, and the repos that releases and commits share.
});

it("carries on when the shared repo list fails", async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/user")) return Response.json({ login: "dev", name: null, avatar_url: "" });
    if (url.includes("sort=pushed")) return new Response("", { status: 500 });
    return Response.json(url.includes("/search/issues") ? { items: [] } : []);
  });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  expect(await getActivity("test-token")).toEqual({ items: [], failedParts: ["commits", "releases"] });
  expect(warn).toHaveBeenCalledTimes(2);
});

it("reports a release failure once and keeps the releases that loaded", async () => {
  const names = ["one", "two", "three"];
  const repos = names.map((name) => ({
    full_name: `dev/${name}`, name, html_url: `https://github.com/dev/${name}`,
    stargazers_count: 0, created_at: "2026-01-02T00:00:00Z",
  }));
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/user")) return Response.json({ login: "dev", name: null, avatar_url: "" });
    if (url.includes("/search/issues")) return Response.json({ items: [] });
    if (url.includes("sort=pushed")) return Response.json(repos);
    if (url.includes("/releases?")) {
      if (!url.includes("/one/")) return new Response("", { status: 403 });
      return Response.json([{
        tag_name: "v1", html_url: "https://github.com/dev/one/releases/tag/v1",
        published_at: "2026-01-04T00:00:00Z",
      }]);
    }
    return Response.json([]);
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});

  const { items, failedParts } = await getActivity("test-token");
  expect(items.map((i) => i.title)).toEqual(["one v1"]);
  expect(failedParts).toEqual(["releases"]);
});
