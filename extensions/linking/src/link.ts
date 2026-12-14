type WebPage = { domain: string; source: string };

type Source =
  | {
      kind: "file" | "folder";
      filename: string;
      absolutePath: string;
      relativePath: string;
      relativeUrl: string;
    }
  | { kind: "mail"; subject: string; sender: string; date: string }
  | (WebPage & { kind: "page" })
  | (WebPage & { kind: "selection"; selection: string; highlightUrl: string });

export type Link = Source & { app: string; title: string; url: string };

export function rawLink(link: Link) {
  return link.kind === "selection" ? link.highlightUrl : link.url;
}

export class LinkingError extends Error {}

export function errorMessage(error: unknown) {
  return error instanceof LinkingError ? error.message : "Could not read the current selection. Please try again.";
}
