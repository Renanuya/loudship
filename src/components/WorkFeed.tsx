import {
  FolderGit2,
  GitCommitHorizontal,
  GitPullRequest,
  Github,
  RefreshCw,
  Rocket,
  TriangleAlert,
} from "lucide-react";
import { Button, buttonVariants } from "./ui/button";
import { Badge } from "./ui/badge";
import { cn } from "@/lib/cn";
import type { ActivityPart, WorkItem, WorkItemType } from "@/lib/types";

const TYPE_META: Record<WorkItemType, { icon: React.ReactNode; label: string }> = {
  pr: { icon: <GitPullRequest className="h-4 w-4" />, label: "Merged PR" },
  release: { icon: <Rocket className="h-4 w-4" />, label: "Release" },
  repo: { icon: <FolderGit2 className="h-4 w-4" />, label: "Project" },
  commits: { icon: <GitCommitHorizontal className="h-4 w-4" />, label: "Commits" },
};

const PART_LABELS: Record<ActivityPart, string> = {
  merged_prs: "merged pull requests",
  projects: "projects",
  releases: "releases",
  commits: "commits",
};

function timeAgo(iso: string): string {
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return "";
  const s = Math.floor((Date.now() - d) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function WorkFeed({
  items,
  failedParts = [],
  loading,
  error,
  connected,
  configured,
  installUrl,
  selectedId,
  onSelect,
  onRefresh,
}: {
  items: WorkItem[];
  failedParts?: ActivityPart[];
  loading: boolean;
  error: string | null;
  connected: boolean;
  configured: boolean;
  installUrl?: string;
  selectedId: string | null;
  onSelect: (item: WorkItem) => void;
  onRefresh: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-2xl font-extrabold tracking-[-0.04em]">Your shipped work</h2>
        {connected && (
          <Button variant="ghost" size="md" onClick={onRefresh} disabled={loading} className="-mr-2 px-2">
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} /> Refresh
          </Button>
        )}
      </div>

      <div className="scroll-thin -mr-1 flex-1 space-y-2 overflow-y-auto pr-1">
        {connected && !loading && !error && failedParts.length > 0 && (
          <p role="status" className="text-sm text-muted">
            Some activity couldn&apos;t load: {failedParts.map((part) => PART_LABELS[part]).join(", ")}. Try Refresh.
          </p>
        )}
        {!connected ? (
          <div className="flex flex-col items-center gap-3 bg-background px-6 py-10 text-center max-lg:h-full max-lg:justify-center">
            <div className="text-foreground">
              <Github className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-medium">Connect GitHub to pull your work</p>
              <p className="mx-auto mt-1 max-w-xs text-xs text-faint">
                Loudship reads your merged PRs, releases, new projects, and recent commits, then
                turns them into posts.
              </p>
            </div>
            {configured ? (
              <a
                href="/api/auth/github"
                className={cn(buttonVariants({ variant: "primary", size: "md" }), "mt-1")}
              >
                <Github className="h-4 w-4" /> Connect GitHub
              </a>
            ) : (
              <p className="mt-1 text-xs text-faint">
                GitHub isn&apos;t set up yet. Add your client ID and secret (see the README).
              </p>
            )}
          </div>
        ) : loading ? (
          <div role="status" aria-label="Loading your work" className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-[68px] animate-pulse bg-background" />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="flex items-start gap-2 bg-danger-soft p-4 text-sm">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <p>
              {error}{" "}
              <a
                href="/api/auth/github"
                className="font-semibold text-accent underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Reconnect GitHub
              </a>
            </p>
          </div>
        ) : items.length === 0 && failedParts.length === 0 ? (
          <div className="bg-background px-6 py-10 text-center text-sm text-faint">
            No recent activity found. Merge a PR or ship a release, then refresh.
          </div>
        ) : (
          items.map((item) => {
            const meta = TYPE_META[item.type];
            const selected = item.id === selectedId;
            return (
              <button
                key={item.id}
                aria-pressed={selected}
                onClick={() => onSelect(item)}
                className={cn(
                  "group w-full cursor-pointer p-3 text-left transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                  selected
                    ? "bg-pick"
                    : "bg-background hover:bg-surface-2",
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "shrink-0",
                      selected ? "text-foreground" : "text-muted",
                    )}
                  >
                    {meta.icon}
                  </span>
                  <Badge tone={selected ? "ink" : "neutral"}>{meta.label}</Badge>
                  <span className={cn("ml-auto text-[0.8125rem]", selected ? "text-foreground" : "text-faint")}>{timeAgo(item.date)}</span>
                </div>
                <p className="mt-2 line-clamp-1 text-[1.0625rem] font-bold tracking-tight">{item.title}</p>
                <p className={cn("mt-0.5 line-clamp-1 text-[0.8125rem]", selected ? "text-foreground" : "text-faint")}>
                  {item.repo}
                  {item.meta ? ` · ${item.meta}` : ""}
                </p>
              </button>
            );
          })
        )}
      </div>

      {connected && installUrl && (
        <p className="mt-3 text-xs text-faint">
          Missing private work?{" "}
          <a
            href={installUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded text-muted underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Choose repos on GitHub
          </a>{" "}
          (read-only), then refresh.
        </p>
      )}
    </div>
  );
}
