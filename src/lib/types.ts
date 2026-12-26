/** Shared types used across the client and API routes. */

export type WorkItemType = "pr" | "release" | "repo" | "commits";

/** A normalized unit of "shipped work" pulled from GitHub. */
export interface WorkItem {
  id: string;
  type: WorkItemType;
  title: string;
  /** Short human summary / body excerpt used as generation context. */
  summary: string;
  repo: string;
  url: string;
  /** ISO date the work happened. */
  date: string;
  /** Optional extra signal: languages, stars, files changed, commit count. */
  meta?: string;
}

export type ActivityPart = "merged_prs" | "projects" | "releases" | "commits";

export interface ActivityFeed {
  items: WorkItem[];
  failedParts: ActivityPart[];
}

export interface GithubConnection {
  connected: boolean;
  login?: string;
  /** GitHub page where the user picks which private repos Loudship may read. */
  installUrl?: string;
  name?: string;
  avatarUrl?: string;
}

export interface LinkedInConnection {
  connected: boolean;
  name?: string;
  email?: string;
  pictureUrl?: string;
}

export interface Connections {
  github: GithubConnection;
  linkedin: LinkedInConnection;
  /** Whether the server has OAuth client credentials configured per provider. */
  configured: { github: boolean; linkedin: boolean };
}

export type Provider = "anthropic" | "openai";
export type Tone = "professional" | "casual" | "storyteller";
export type Length = "short" | "medium" | "long";

export interface Settings {
  provider: Provider;
  model: string;
  /** Per-provider API keys, stored ONLY in the browser (localStorage), never sent to our server. */
  keys: Record<Provider, string>;
}

export interface GenerationOptions {
  tone: Tone;
  length: Length;
  styleId: string;
  humble: boolean;
  emoji: boolean;
  hashtags: boolean;
}
