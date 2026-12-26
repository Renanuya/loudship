import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { WorkFeed } from "./WorkFeed";
import type { WorkItem } from "@/lib/types";

const props = {
  connected: true, configured: true, loading: false, error: null,
  selectedId: null, onSelect: () => {}, onRefresh: () => {},
};
const item: WorkItem = {
  id: "repo:example/project", type: "repo", title: "Example project", summary: "",
  repo: "example/project", url: "https://example.com/project", date: "2026-01-02T00:00:00Z",
};

it("shows which part failed without hiding the work that loaded", () => {
  const markup = renderToStaticMarkup(<WorkFeed {...props} items={[item]} failedParts={["releases"]} />);
  expect(markup).toContain("releases. Try Refresh.");
  expect(markup).toContain("Example project");
});

it("only shows the normal empty state when no parts failed", () => {
  const partial = renderToStaticMarkup(<WorkFeed {...props} items={[]} failedParts={["commits"]} />);
  expect(partial).toContain("commits. Try Refresh.");
  expect(partial).not.toContain("No recent activity found");

  const complete = renderToStaticMarkup(<WorkFeed {...props} items={[]} failedParts={[]} />);
  expect(complete).toContain("No recent activity found");
  expect(complete).not.toContain("Try Refresh.");
});
