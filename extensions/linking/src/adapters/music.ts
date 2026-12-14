import { environment, getSelectedText } from "@raycast/api";
import { isAbsolute } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Link, LinkingError } from "../link";
import { readWindow } from "./accessibility";
import { readApplication, runOSA } from "./automation";

const appleMusic = "com.apple.Music";
const neteaseMusic = "com.netease.163music";
export const musicApps = new Set([appleMusic, neteaseMusic]);

type Track = {
  title: string;
  artist: string;
  address: string;
  location: string;
  persistentId: string;
  databaseId: number;
};
type AccessibleLink = { url: string; title: string };
type MusicWindow = { focused: AccessibleLink[]; selected: AccessibleLink[]; page: AccessibleLink[] };

// Read the focused item, selected rows, and document URL. Ordinary links elsewhere in the window
// can belong to recommendations and must not become the current song's link.
const windowScript = `
  function link(node) {
    return { url: text(node, "AXURL") || text(node, "AXDocument"), title: text(node, "AXTitle") || text(node, "AXDescription") };
  }
  function links(root, limit) {
    const queue = [root];
    const output = [];
    for (let count = 0; queue.length && count < limit; count++) {
      const node = queue.shift();
      if (!node) continue;
      const item = link(node);
      if (item.url) output.push(item);
      if (queue.length < limit) queue.push(...children(node).slice(0, limit - queue.length));
    }
    return output;
  }
  const focused = [];
  let node = attribute(app, "AXFocusedUIElement");
  for (let depth = 0; node && depth < 6; depth++) {
    const role = text(node, "AXRole");
    if (role === "AXWindow" || role === "AXApplication" || role === "AXWebArea") break;
    const item = link(node);
    if (item.url) focused.push(item);
    node = attribute(node, "AXParent");
  }
  const selected = [];
  const page = [link(window)];
  const queue = [window];
  for (let count = 0; queue.length && count < 500; count++) {
    const item = queue.shift();
    if (!item) continue;
    const role = text(item, "AXRole");
    if (role === "AXWebArea") page.push(link(item));
    const isSelected = attribute(item, "AXSelected");
    if (isSelected && ObjC.unwrap(isSelected) === true) selected.push(...links(item, 60));
    if (queue.length < 500) queue.push(...children(item).slice(0, 500 - queue.length));
  }
  return { focused, selected, page };
`;

function catalogUrl(value: string, bundleId: string): string | undefined {
  if (!URL.canParse(value)) return;
  const url = new URL(value);
  if (url.username || url.password || !["http:", "https:"].includes(url.protocol)) return;
  if (bundleId === appleMusic) {
    if (url.hostname !== "music.apple.com" || !/\/(?:album|song|playlist|station|artist)\//.test(url.pathname)) return;
    url.protocol = "https:";
    return url.href;
  }
  if (url.hostname !== "music.163.com" && url.hostname !== "y.music.163.com") return;
  const route = url.hash.startsWith("#/") ? new URL("https://music.163.com" + url.hash.slice(1)) : url;
  if (!/^\/(?:m\/)?(?:song|album|playlist|artist|djradio|program)\/?$/.test(route.pathname)) return;
  const id = route.searchParams.get("id");
  if (!id || !/^[1-9]\d*$/.test(id)) return;
  return `https://music.163.com/${route.pathname.split("/").filter(Boolean).at(-1)}?id=${id}`;
}

async function accessibleLinks(bundleId: string, app: string): Promise<Link[]> {
  const snapshot = await readWindow<MusicWindow>(bundleId, windowScript);
  if (!snapshot) return [];
  for (const [scope, candidates] of Object.entries(snapshot)) {
    const links = new Map<string, Link>();
    for (const item of candidates) {
      const url = catalogUrl(item.url, bundleId);
      if (url) links.set(url, { kind: "item", app, title: item.title.trim() || app, url });
    }
    if (scope === "selected") {
      const songs = [...links.values()].filter((item) => {
        const url = new URL(item.url);
        return /\/song(?:\/|$)/.test(url.pathname) || (bundleId === appleMusic && url.searchParams.has("i"));
      });
      if (songs.length) return songs;
    }
    if (links.size === 1) return [...links.values()];
  }
  return [];
}

function titleOf(track: Track) {
  return [track.title.trim(), track.artist.trim()].filter(Boolean).join(" · ");
}

function trackLink(track: Track): Link | undefined {
  const title = titleOf(track);
  if (!title) return;
  const direct = catalogUrl(track.address, appleMusic);
  if (direct) return { kind: "item", app: "Music", title, url: direct };
  const location = track.location;
  if (isAbsolute(location)) return { kind: "item", app: "Music", title, url: pathToFileURL(location).href };
  if (URL.canParse(location)) {
    const url = new URL(location);
    if (url.protocol === "file:" && !url.hostname) {
      try {
        return { kind: "item", app: "Music", title, url: pathToFileURL(fileURLToPath(url)).href };
      } catch {
        // A malformed path does not prevent a title search.
      }
    }
  }
  if (/^[\da-f]{16}$/i.test(track.persistentId) && Number.isSafeInteger(track.databaseId) && track.databaseId > 0) {
    const context = encodeURIComponent(JSON.stringify({ kind: "track", id: track.persistentId }));
    return {
      kind: "item",
      app: "Music",
      title,
      url: `raycast://extensions/${environment.ownerOrAuthorName}/${environment.extensionName}/open-app-item?context=${context}`,
    };
  }
  // Music does not expose a catalog ID for ordinary library tracks in its scripting dictionary.
  return {
    kind: "search",
    app: "Music",
    title: `Search Apple Music for ${title}`,
    url: `https://music.apple.com/search?term=${encodeURIComponent([track.title, track.artist].filter(Boolean).join(" "))}`,
  };
}

export async function musicLinks(bundleId: string): Promise<Link[]> {
  if (bundleId === appleMusic) {
    const tracks = await readApplication<Track[]>(
      bundleId,
      `function read(item, name) {
         try { const value = item[name](); return value ? String(value) : ""; } catch (_) { return ""; }
       }
       let tracks = [];
       try { tracks = app.selection(); } catch (_) {}
       if (!Array.isArray(tracks) || !tracks.length) {
         tracks = [];
         try { const current = app.currentTrack(); if (current.exists()) tracks = [current]; } catch (_) {}
       }
       return tracks.map(track => ({ title: read(track, "name"), artist: read(track, "artist"), address: read(track, "address"), location: read(track, "location"), persistentId: read(track, "persistentID"), databaseId: Number(read(track, "databaseID")) }));`,
    );
    const links = tracks.map(trackLink);
    if (links.length && links.every((link): link is Link => !!link)) return links;
    const accessible = await accessibleLinks(bundleId, "Music");
    if (accessible.length) return accessible;
    throw new LinkingError(
      "Select a song in Music or start playback first. Some streaming tracks need Share > Copy Link.",
    );
  }
  if (bundleId !== neteaseMusic) throw new LinkingError("This music app is not supported.");
  const accessible = await accessibleLinks(bundleId, "NetEase Music");
  if (accessible.length) return accessible;
  const selection = (await getSelectedText().catch(() => "")).trim();
  if (selection && selection.length <= 200 && !/[\r\n\0]/.test(selection)) {
    return [
      {
        kind: "search",
        app: "NetEase Music",
        title: `Search NetEase Music for ${selection}`,
        url: `https://music.163.com/#/search/m/?s=${encodeURIComponent(selection)}&type=1`,
      },
    ];
  }
  throw new LinkingError("Open song details in NetEase Music, or select a short song title to copy a search link.");
}

export async function openTrack(id: unknown): Promise<void> {
  if (typeof id !== "string" || !/^[\da-f]{16}$/i.test(id)) throw new LinkingError("This Music track link is invalid.");
  const result = await runOSA(
    "JavaScript",
    `function run(argv) {
      const app = Application(argv[0]);
      app.activate();
      if (!app.libraryPlaylists.length) return "missing";
      const tracks = app.libraryPlaylists[0].tracks.whose({ persistentID: argv[1] });
      if (!tracks.length) return "missing";
      app.reveal(tracks[0]);
      return "opened";
    }`,
    appleMusic,
    id,
  );
  if (result !== "opened") throw new LinkingError("Track not found in this Mac’s Music library.");
}
