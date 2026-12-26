import type { z } from "zod";
import { errorKind, HttpError, log } from "./log";
import { githubCommits, githubReleases, githubRepos, githubSearch, githubUser } from "./schemas";
import type { ActivityFeed, ActivityPart, WorkItem } from "./types";

/** Minimal GitHub REST client used by the activity API route. */

const API = "https://api.github.com";

async function gh<T>(token: string, path: string, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "loudship",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new HttpError(res.status);
  }
  return schema.parse(await res.json());
}

function truncate(s: string | null | undefined, n = 400): string {
  if (!s) return "";
  const clean = s.replace(/\r/g, "").trim();
  return clean.length > n ? `${clean.slice(0, n)}…` : clean;
}

function repoShort(fullName: string): string {
  return fullName.split("/").slice(-1)[0] ?? fullName;
}

export function getUser(token: string) {
  return gh(token, "/user", githubUser);
}

/** Pull a unified, recent feed of the user's shipped work. */
export async function getActivity(token: string): Promise<ActivityFeed> {
  const user = await getUser(token);
  const login = user.login;
  const items: WorkItem[] = [];
  const failedParts = new Set<ActivityPart>();

  function skipped(part: ActivityPart, e: unknown) {
    failedParts.add(part);
    log("warn", "github_part_skipped", { part, reason: errorKind(e) });
    return null;
  }

  // Shared by the releases and commits parts.
  const pushedRepos = gh(
    token,
    "/user/repos?affiliation=owner&sort=pushed&direction=desc&per_page=10",
    githubRepos,
  );

  // Each part adds its own items and handles its own failure, so all four can run at once.

  // 1) Merged pull requests (the core "I shipped X" — includes private repos the user picked).
  const mergedPrs = async () => {
    try {
      const q = encodeURIComponent(`is:pr is:merged author:${login}`);
      const search = await gh(
        token,
        `/search/issues?q=${q}&sort=updated&order=desc&per_page=15`,
        githubSearch,
      );
      for (const pr of search.items) {
        const repo = pr.repository_url.replace(`${API}/repos/`, "");
        items.push({
          id: `pr:${pr.html_url}`,
          type: "pr",
          title: pr.title,
          summary: truncate(pr.body),
          repo,
          url: pr.html_url,
          date: pr.closed_at ?? pr.updated_at,
        });
      }
    } catch (e) {
      skipped("merged_prs", e);
    }
  };

  // 2) Newly created repos / projects.
  const projects = async () => {
    try {
      const created = await gh(
        token,
        "/user/repos?affiliation=owner&sort=created&direction=desc&per_page=10",
        githubRepos,
      );
      for (const r of created.slice(0, 6)) {
        items.push({
          id: `repo:${r.full_name}`,
          type: "repo",
          title: r.name,
          summary: truncate(r.description),
          repo: r.full_name,
          url: r.html_url,
          date: r.created_at,
          meta: [r.language, r.stargazers_count ? `★ ${r.stargazers_count}` : null]
            .filter(Boolean)
            .join(" · "),
        });
      }
    } catch (e) {
      skipped("projects", e);
    }
  };

  // 3) Releases on the most recently pushed repos.
  const releases = async () => {
    try {
      const releaseLists = await Promise.all(
        (await pushedRepos).slice(0, 8).map(async (r) => {
          try {
            const rels = await gh(token, `/repos/${r.full_name}/releases?per_page=1`, githubReleases);
            return rels[0] ? { repo: r.full_name, rel: rels[0] } : null;
          } catch (e) {
            return skipped("releases", e);
          }
        }),
      );
      for (const entry of releaseLists) {
        if (!entry) continue;
        const { repo, rel } = entry;
        if (!rel.published_at) continue;
        items.push({
          id: `release:${rel.html_url}`,
          type: "release",
          title: `${repoShort(repo)} ${rel.tag_name}`,
          summary: truncate(rel.body || rel.name),
          repo,
          url: rel.html_url,
          date: rel.published_at,
          meta: rel.tag_name,
        });
      }
    } catch (e) {
      skipped("releases", e);
    }
  };

  // 4) Recent commit activity — list commits the user authored on their most
  //    recently pushed repos. Private repos count only where the user installed
  //    the GitHub App.
  const recentCommits = async () => {
    try {
      const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 60).toISOString(); // last 60 days
      const commitLists = await Promise.all(
        (await pushedRepos).slice(0, 8).map(async (r) => {
          try {
            const commits = await gh(
              token,
              `/repos/${r.full_name}/commits?author=${encodeURIComponent(login)}&since=${since}&per_page=10`,
              githubCommits,
            );
            return { repo: r.full_name, commits };
          } catch (e) {
            return skipped("commits", e);
          }
        }),
      );
      for (const entry of commitLists) {
        if (!entry || entry.commits.length < 1) continue;
        const { repo, commits } = entry;
        const messages = commits
          .slice(0, 4)
          .map((c) => c.commit.message.split("\n")[0].trim())
          .filter(Boolean);
        items.push({
          id: `commits:${repo}`,
          type: "commits",
          title: `Recent work on ${repoShort(repo)}`,
          summary: truncate(messages.join(" · ")),
          repo,
          url: `https://github.com/${repo}/commits`,
          date: commits[0].commit.author?.date ?? new Date().toISOString(),
          meta: `${commits.length} commit${commits.length === 1 ? "" : "s"}`,
        });
      }
    } catch (e) {
      skipped("commits", e);
    }
  };

  await Promise.all([mergedPrs(), projects(), releases(), recentCommits()]);

  // Sort newest-first, de-dupe by id, cap the feed.
  const seen = new Set<string>();
  return {
    items: items
      .filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 40),
    failedParts: [...failedParts].sort(),
  };
}
