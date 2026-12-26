"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { Header } from "@/components/Header";
import { WorkFeed } from "@/components/WorkFeed";
import { Generator } from "@/components/Generator";
import { SettingsDialog } from "@/components/SettingsDialog";
import { useGenerationOptions, useSettings } from "@/lib/store";
import type { ActivityFeed, Connections, WorkItem } from "@/lib/types";

/** Human-readable copy for the codes the OAuth routes redirect back with. */
const ERRORS: Record<string, string> = {
  github_not_configured:
    "GitHub isn't set up yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET (see the README).",
  linkedin_not_configured:
    "LinkedIn isn't set up yet. Add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET (see the README).",
  github_state: "Your GitHub sign-in expired or failed a security check. Try connecting again.",
  github_token: "GitHub didn't return an access token. Try connecting again.",
  github_exchange: "Couldn't finish connecting to GitHub. Try again.",
  linkedin_state: "Your LinkedIn sign-in expired or failed a security check. Try connecting again.",
  linkedin_token: "LinkedIn didn't return an access token. Try connecting again.",
  linkedin_exchange: "Couldn't finish connecting to LinkedIn. Try again.",
};

/** Used when the check itself fails, so the page never waits forever. */
const DISCONNECTED: Connections = {
  github: { connected: false },
  linkedin: { connected: false },
  configured: { github: true, linkedin: false },
};

const EMPTY_FEED: ActivityFeed = { items: [], failedParts: [] };

type Banner = { kind: "ok" | "err"; text: string } | null;

export default function Home() {
  const { value: settings, update: updateSettings } = useSettings();
  const { value: options, update: updateOptions } = useGenerationOptions();

  const [connections, setConnections] = useState<Connections | null>(null);
  const [feed, setFeed] = useState<ActivityFeed>(EMPTY_FEED);
  const [loadingItems, setLoadingItems] = useState(false);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [selected, setSelected] = useState<WorkItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [banner, setBanner] = useState<Banner>(null);

  const hasKey = Boolean(settings.keys[settings.provider]?.trim());
  const ghConnected = connections?.github.connected ?? false;

  const fetchConnections = useCallback(async () => {
    let next = DISCONNECTED;
    try {
      const res = await fetch("/api/connections", { cache: "no-store" });
      if (res.ok) next = (await res.json()) as Connections;
    } catch {
      /* offline: show the Connect button, which explains itself when pressed */
    }
    setConnections(next);
  }, []);

  const fetchActivity = useCallback(async () => {
    setLoadingItems(true);
    setItemsError(null);
    try {
      const res = await fetch("/api/github/activity", { cache: "no-store" });
      const data = (await res.json()) as
        | ActivityFeed
        | { error: string; message?: string };
      if (!res.ok || "error" in data) {
        const msg = "message" in data && data.message ? data.message : "Please reconnect GitHub.";
        setItemsError(msg);
        setFeed(EMPTY_FEED);
      } else {
        setFeed(data);
        // Keep the current selection if it still exists (refresh its object
        // reference to the latest data); otherwise fall back to the newest item.
        setSelected((prev) => {
          if (prev) {
            const match = data.items.find((i) => i.id === prev.id);
            if (match) return match;
          }
          return data.items[0] ?? null;
        });
      }
    } catch (e) {
      setItemsError(e instanceof Error ? e.message : "Network error");
      setFeed(EMPTY_FEED);
    } finally {
      setLoadingItems(false);
    }
  }, []);

  // Initial load + handle OAuth redirect (?connected / ?error).
  useEffect(() => {
    // Fetch-on-mount: synchronizes UI with the backend's connection state. The
    // setState happens after `await`, which the lint rule can't see across.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchConnections();

    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const error = params.get("error");

    if (connected) {
      setBanner({
        kind: "ok",
        text:
          connected === "github"
            ? "GitHub connected. Pulling your shipped work now."
            : "LinkedIn connected. Drafts can now use your name.",
      });
    } else if (error) {
      setBanner({ kind: "err", text: ERRORS[error] ?? "Something went wrong. Please try again." });
      if (error.endsWith("not_configured")) setSettingsOpen(true);
    }

    if (connected || error) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [fetchConnections]);

  // Pull activity whenever GitHub becomes connected; clear it on disconnect.
  useEffect(() => {
    // Data-fetch effect synchronizing the feed with the GitHub connection.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ghConnected) fetchActivity();
    else {
      setFeed(EMPTY_FEED);
      setSelected(null);
    }
  }, [ghConnected, fetchActivity]);

  // Good news leaves by itself. A problem stays, so there is time to read it.
  useEffect(() => {
    if (banner?.kind !== "ok") return;
    const t = setTimeout(() => setBanner(null), 6000);
    return () => clearTimeout(t);
  }, [banner]);

  const composerRef = useRef<HTMLDivElement>(null);
  const selectWork = (item: WorkItem) => {
    setSelected(item);
    // On small screens the composer sits below the list, so bring it into view.
    if (window.matchMedia("(max-width: 1023px)").matches) composerRef.current?.scrollIntoView();
  };

  return (
    <>
      <Header
        connections={connections}
        hasKey={hasKey}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {banner && (
        // Floats, so the page doesn't jump when it comes and goes.
        <div className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-xl items-center gap-2 bg-foreground pl-4 text-sm font-semibold text-white">
          <p role={banner.kind === "ok" ? "status" : "alert"} className="flex-1 py-3">
            {banner.text}
          </p>
          <button
            onClick={() => setBanner(null)}
            aria-label="Dismiss"
            className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center hover:text-pick focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pick"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5">
        {/* The landing page makes the pitch. Here the work comes first. */}
        <h1 className="mb-5 text-balance text-3xl font-extrabold leading-none tracking-[-0.04em]">
          Turn your shipped work into LinkedIn posts
        </h1>

        {/* Workspace */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          {/* Left: shipped work */}
          <div className="lg:sticky lg:top-[5.5rem] lg:h-[calc(100vh-7rem)]">
            <div className="flex h-full flex-col bg-surface p-4">
              <div className="h-[28rem] min-h-0 lg:h-auto lg:flex-1">
                <WorkFeed
                  items={feed.items}
                  failedParts={feed.failedParts}
                  loading={connections === null || loadingItems}
                  error={itemsError}
                  connected={connections === null || ghConnected}
                  configured={connections?.configured.github ?? true}
                  installUrl={connections?.github.installUrl}
                  selectedId={selected?.id ?? null}
                  onSelect={selectWork}
                  onRefresh={fetchActivity}
                />
              </div>
            </div>
          </div>

          {/* Right: composer */}
          <div ref={composerRef} className="scroll-mt-20">
            <Generator
              selectedItem={selected}
              settings={settings}
              options={options}
              updateOptions={updateOptions}
              linkedInName={connections?.linkedin.name}
              hasKey={hasKey}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 py-8 text-xs text-faint">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5">
          <p>Loudship writes the drafts. You decide what gets posted.</p>
          <a
            href="https://www.linkedin.com/feed/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 py-3 text-muted transition-colors hover:text-foreground"
          >
            Open LinkedIn <ArrowRight className="h-3 w-3" />
          </a>
        </div>
      </footer>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        updateSettings={updateSettings}
        connections={connections}
        onRefreshConnections={fetchConnections}
      />
    </>
  );
}
