import { getSelectedText } from "@raycast/api";
import { Link, LinkingError } from "../link";
import { readApplication } from "./automation";

export const browsers = new Map([
  ["com.apple.Safari", "Safari"],
  ["com.google.Chrome", "Google Chrome"],
  ["com.microsoft.edgemac", "Microsoft Edge"],
  ["com.brave.Browser", "Brave"],
  ["company.thebrowser.Browser", "Arc"],
]);

function sourceName(page: URL, title: string) {
  if (page.hostname === "github.com" || page.hostname === "www.github.com") {
    const [, owner, repo] = page.pathname.split("/");
    const sections = ["orgs", "users", "settings", "topics", "collections", "marketplace", "features", "sponsors"];
    if (owner && repo && !sections.includes(owner) && /^[\w.-]+$/.test(repo)) return `${owner}/${repo}`;
  }
  return title.length <= 80 ? title : page.hostname;
}

function fragmentText(text: string) {
  // Hyphens and commas delimit parts of a text directive.
  return encodeURIComponent(text).replace(/[-!'()*]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());
}

function textRange(selection: string) {
  const lines = selection
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 1 && Array.from(selection).length <= 240) return fragmentText(selection);

  // An exact match cannot cross block boundaries. Keep both ends, including for text without spaces.
  const start = lines[0].split(/\s+/).slice(0, 8).join(" ");
  const end = lines[lines.length - 1].split(/\s+/).slice(-8).join(" ");
  return (
    fragmentText(Array.from(start).slice(0, 96).join("")) + "," + fragmentText(Array.from(end).slice(-96).join(""))
  );
}

export function highlightUrl(url: string, selection: string) {
  const hash = url.indexOf("#");
  const marker = hash < 0 ? -1 : url.indexOf(":~:", hash);
  const page = marker < 0 ? url : url.slice(0, marker);
  const directives = marker < 0 ? "" : url.slice(marker + 3);
  const other = directives.split("&").filter((part) => part && !part.startsWith("text="));
  return page + (hash < 0 ? "#" : "") + ":~:" + [...other, "text=" + textRange(selection)].join("&");
}

export async function browserLinks(bundleId: string, app: string): Promise<Link[]> {
  const safari = bundleId === "com.apple.Safari";
  const [tab, selected] = await Promise.all([
    readApplication<{ title: string; url: string } | null>(
      bundleId,
      `if (!app.windows.length) return null;
       const tab = app.windows[0].${safari ? "currentTab" : "activeTab"}();
       return { title: tab.${safari ? "name" : "title"}(), url: tab.url() };`,
    ),
    // Raycast rejects the promise when the frontmost app has no selection.
    getSelectedText().catch(() => ""),
  ]);
  if (!tab?.url || !/^https?:\/\//i.test(tab.url) || !URL.canParse(tab.url)) {
    throw new LinkingError("Open an HTTP or HTTPS webpage first.");
  }
  const { url } = tab;
  const parsed = new URL(url);
  const domain = parsed.hostname;
  const title = tab.title?.trim() || domain;
  const page = { app, url, domain, title, source: sourceName(parsed, title) };
  const selection = selected.trim();
  if (!selection || selection === url) return [{ ...page, kind: "page" }];
  return [
    {
      ...page,
      kind: "selection",
      selection,
      highlightUrl: highlightUrl(url, selection),
    },
  ];
}
