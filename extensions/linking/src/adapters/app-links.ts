import { getSelectedText } from "@raycast/api";
import { Link, LinkingError } from "../link";
import { readWindow } from "./accessibility";
import { runOSA } from "./automation";

export const chatApps = new Set(["com.openai.codex", "com.openai.chat"]);
export const tickTickApps = new Set(["com.TickTick.task.mac", "com.TickTick.task.mac.mas"]);

type Page = { title: string; url: string };

// Only inspect the window and its document. Sidebar links, embedded pages, and
// message contents are never reliable identifiers for the active conversation.
const pageScript = `
  const pages = [{ title: text(window, "AXTitle"), url: text(window, "AXDocument") || text(window, "AXURL") }];
  const queue = [window];
  for (let count = 0; queue.length && count < 90; count++) {
    const node = queue.shift();
    const role = text(node, "AXRole");
    if (role === "AXWebArea") {
      pages.push({ title: text(node, "AXTitle"), url: text(node, "AXURL") });
    } else if (role !== "AXTextArea" && role !== "AXTextField") {
      queue.push(...children(node).slice(0, 90 - queue.length));
    }
  }
  return pages;
`;

function standardUrl(input: string) {
  if (!URL.canParse(input)) return;
  const url = new URL(input);
  if (!url.username && !url.password && !url.port) return url;
}

function chatUrl(input: string) {
  const url = standardUrl(input);
  if (!url) return;
  if (url.protocol === "https:" && ["chatgpt.com", "chat.openai.com"].includes(url.hostname)) {
    if (/^\/(?:g\/[\w-]+\/)?c\/[\w-]+\/?$/.test(url.pathname)) return "https://chatgpt.com" + url.pathname;
    return;
  }
  let route: string;
  if (url.protocol === "codex:" && url.hostname === "threads") route = "/threads" + url.pathname;
  else if ((url.protocol === "app:" && url.hostname === "-") || (url.protocol === "file:" && url.hash)) {
    route = url.hash ? url.hash.replace(/^#\/?/, "/") : url.pathname;
  } else return;
  const [path, query] = route.split("?");
  const match = path.match(
    /^\/(?:local|threads?|hotkey-window\/thread)\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\/?$/i,
  );
  if (!match) return;
  const host = new URLSearchParams(query).get("hostId") || url.searchParams.get("hostId");
  return `codex://threads/${match[1]}` + (host ? "?hostId=" + encodeURIComponent(host) : "");
}

function tickTickUrl(input: string) {
  const url = standardUrl(input);
  if (!url) return;
  if (url.protocol === "ticktick:" && /^widget\.view\.task\.in\.(smart)?project$/.test(url.hostname)) {
    if (/^\/[\w-]+\/[\da-f]{24}$/i.test(url.pathname)) return `ticktick://${url.hostname}${url.pathname}`;
  }
  const web = url.protocol === "https:" && ["ticktick.com", "www.ticktick.com"].includes(url.hostname);
  if (!web && !(url.protocol === "ticktick:" && !url.hostname)) return;
  if (!/^\/webapp\/?$/.test(url.pathname)) return;
  const task = url.hash.match(/^#(?:p|q|t)\/[\w-]+\/(?:tasks|notes)\/[\da-f]{24}(?=$|[/?])/i);
  if (task) return "https://ticktick.com/webapp/" + task[0];
}

function storeUrl(input: string) {
  const url = standardUrl(input);
  if (!url || !["https:", "macappstore:", "itms-apps:", "itms-appss:"].includes(url.protocol)) return;
  if (url.hostname !== "apps.apple.com" && url.hostname !== "itunes.apple.com") return;
  const match = url.pathname.match(/^\/(?:[a-z]{2}\/)?(?:mac\/)?app\/(?:[^/]+\/)?id(\d+)\/?$/i);
  if (match) return "https://apps.apple.com/app/id" + match[1];
}

// Use only the invoking application's dedicated link command. Generic Copy can
// point at a message body or an unrelated text field.
async function menuLink(bundle: string, labels: string[]) {
  return readWindow<Page>(
    bundle,
    `const labels = ${JSON.stringify(labels)};
     const bar = attribute(app, "AXMenuBar");
     for (const top of children(bar).slice(1)) {
       const menu = children(top)[0];
       for (const entry of children(menu)) {
         if (!labels.includes(text(entry, "AXTitle").toLowerCase())) continue;
         const enabled = attribute(entry, "AXEnabled");
         if (!enabled || !ObjC.unwrap(enabled)) continue;
         return withTemporaryClipboard(() => press(entry), copiedLink);
       }
     }
     return null;`,
  );
}

function item(app: string, title: string, url: string): Link[] {
  return [{ kind: "item", app, title: title.trim() || app, url }];
}

// The desktop app can hide the document URL. Send its documented Copy Chat
// Deep Link shortcut only to the same active process, never to the system at large.
const chatShortcut = `
  if (!runningApp.active) return null;
  ObjC.bindFunction("CGEventSourceCreate", ["id", ["int"]]);
  const source = $.CGEventSourceCreate(0);
  if (source.isNil()) return null;
  ObjC.bindFunction("CGEventCreateKeyboardEvent", ["id", ["id", "unsigned short", "bool"]]);
  ObjC.bindFunction("CGEventSetFlags", ["void", ["id", "unsigned long long"]]);
  ObjC.bindFunction("CGEventPostToPid", ["void", ["int", "id"]]);
  return withTemporaryClipboard(() => {
    if (!runningApp.active) return false;
    for (const down of [true, false]) {
      const event = $.CGEventCreateKeyboardEvent(source, 37, down);
      if (event.isNil()) return false;
      $.CGEventSetFlags(event, (1 << 20) | (1 << 19));
      $.CGEventPostToPid(runningApp.processIdentifier, event);
    }
    return true;
  }, copiedLink);
`;

export async function chatLinks(bundle: string, app: string): Promise<Link[]> {
  const pages = (await readWindow<Page[]>(bundle, pageScript)) || [];
  const title = pages[0]?.title || app;
  const local = pages.filter((page) => page.url.startsWith("app:") || page.url.startsWith("codex:"));
  const documents = local.length ? local : pages;
  const links = new Map(documents.map((page) => [chatUrl(page.url), page]));
  links.delete(undefined);
  if (links.size === 1) {
    for (const [url, page] of links) {
      if (url) return item(app, page.title || title, url);
    }
  }
  const copied = await menuLink(bundle, [
    "copy chat deep link",
    "copy thread deep link",
    "copy thread link",
    "copy deeplink",
    "copy deep link",
    "复制聊天深度链接",
    "复制对话深度链接",
    "复制会话链接",
    "复制深度链接",
    "chat-deeplink kopieren",
  ]);
  const link = copied || (bundle === "com.openai.codex" ? await readWindow<Page>(bundle, chatShortcut, false) : null);
  const url = chatUrl(link?.url || "");
  if (url) return item(app, link?.title || title, url);
  throw new LinkingError("Try Copy Codex Chat Link, or open the ChatGPT conversation in a browser.");
}

export async function tickTickLinks(bundle: string): Promise<Link[]> {
  const current = await readWindow<Page>(
    bundle,
    'return {title: text(window, "AXTitle"), url: text(window, "AXDocument") || text(window, "AXURL")};',
  );
  const direct = tickTickUrl(current?.url || "");
  if (direct) return item("TickTick", current?.title || "", direct);
  const copied = await menuLink(bundle, [
    "copy task link",
    "copy note link",
    "复制任务链接",
    "复制笔记链接",
    "aufgabenlink kopieren",
    "notizlink kopieren",
  ]);
  const url = tickTickUrl(copied?.url || "");
  if (url) return item("TickTick", copied?.title || current?.title || "", url);

  const title = (await getSelectedText().catch(() => "")).trim();
  if (!title || title.length > 500 || /[\r\n\0]/.test(title)) {
    throw new LinkingError("Select the full title of a task or note in TickTick first.");
  }
  // TickTick's scripting dictionary exposes search, but no selected task.
  // Filter in the app bridge so that task bodies never enter the extension.
  const match = await runOSA(
    "JavaScript",
    `function run(argv) {
    const app = Application(argv[0]);
    const tasks = JSON.parse(app.searchTasks(argv[1]) || "[]");
    const matches = tasks.filter(task => task.title && task.title.trim() === argv[1]);
    return matches.length === 1 ? matches[0].id : "";
  }`,
    bundle,
    title,
  );
  if (!/^[\da-f]{24}$/i.test(match))
    throw new LinkingError("No unique TickTick match. Select the full task or note title.");
  return item("TickTick", title, "https://ticktick.com/webapp/#q/all/tasks/" + match);
}

// Only open the share picker on a product page. Copy is the only permitted
// destination, and only inside that picker.
const storeProduct = `
  const queue = [window];
  let product = false;
  let share = null;
  for (let i = 0; queue.length && i < 260; i++) {
    const node = queue.shift();
    const role = text(node, "AXRole");
    if (/product[ _]?page/i.test(text(node, "AXIdentifier"))) product = true;
    if (["AXButton", "AXMenuButton", "AXPopUpButton"].includes(role) &&
        ["AXDescription", "AXTitle", "AXHelp"].some(key => /^(Share|Teilen|分享|共享|Share App|分享 App|共享 App)(…|[.]{3})?$/i.test(text(node,key)))) {
      share = node;
    }
    if (product && share) break;
    if (!["AXStaticText", "AXTextField", "AXTextArea"].includes(role)) queue.push(...children(node).slice(0, 260-queue.length));
  }
  if (!product) return null;
  const title = text(window, "AXTitle");
  const fallback = { title, url: "" };
  if (!share || !press(share)) return fallback;
  let picker;
  for (let attempt = 0; attempt < 8; attempt++) {
    delay(0.1);
    const roots = [attribute(app, "AXFocusedUIElement"), attribute(share, "AXShownMenuUIElement"),
      ...children(share), ...children(window), ...children(app)];
    for (const node of roots) {
      if (!node) continue;
      const role = text(node, "AXRole");
      if (role === "AXMenu" || role === "AXPopover" || role === "AXSheet") { picker = node; break; }
      if (role === "AXMenuItem") { picker = attribute(node, "AXParent"); break; }
    }
    if (picker) break;
  }
  if (!picker) return fallback;
  const entries = children(picker);
  for (let i = 0; entries.length && i < 120; i++) {
    const entry = entries.shift();
    const name = text(entry, "AXTitle") || text(entry, "AXDescription");
    if (/^(Copy Link|Copy|Link kopieren|Kopieren|复制链接|复制|拷贝链接|拷贝)$/i.test(name) &&
        ["AXButton", "AXMenuItem", "AXRow"].includes(text(entry, "AXRole"))) {
      return withTemporaryClipboard(() => press(entry), copiedLink) || fallback;
    }
    entries.push(...children(entry).slice(0,120-entries.length));
  }
  $.AXUIElementPerformAction(picker, $("AXCancel"));
  return fallback;
`;

export async function appStoreLinks(): Promise<Link[]> {
  const bundle = "com.apple.AppStore";
  const pages = (await readWindow<Page[]>(bundle, pageScript)) || [];
  for (const page of pages) {
    const url = storeUrl(page.url);
    if (url) return item("App Store", page.title, url);
  }
  const copied =
    (await menuLink(bundle, ["copy link", "复制链接", "link kopieren"])) ||
    (await readWindow<Page>(bundle, storeProduct));
  const url = storeUrl(copied?.url || "");
  if (url) return item("App Store", copied?.title || pages[0]?.title || "", url);
  const title = copied?.title.trim();
  if (title && title !== "App Store") {
    return [
      {
        kind: "search",
        app: "App Store",
        title: "Search the App Store for " + title,
        url: "https://apps.apple.com/mac/search?term=" + encodeURIComponent(title),
      },
    ];
  }
  throw new LinkingError("Open an App Store product page or use Share > Copy Link.");
}
