import { basename, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { Link, LinkingError } from "../link";
import { activeDocument, scriptedDocuments } from "./active-document";
import { runScript } from "./automation";
import { fileLink } from "./file";

export const documentApps = new Set([
  ...scriptedDocuments,
  "com.apple.TextEdit",
  "com.apple.iWork.Pages",
  "com.apple.iWork.Numbers",
  "com.apple.iWork.Keynote",
  "com.apple.QuickTimePlayerX",
]);

// Read the invoking app's document URL without opening the file or switching windows.
const documentScript = `
function run(argv) {
  ObjC.import("AppKit");
  ObjC.import("ApplicationServices");
  ObjC.bindFunction("AXUIElementCreateApplication", ["id", ["int"]]);
  ObjC.bindFunction("AXUIElementCopyAttributeValue", ["int", ["id", "id", "id*"]]);

  function attribute(element, name) {
    const value = Ref();
    const status = $.AXUIElementCopyAttributeValue(element, $(name), value);
    if (status === -25211) throw new Error("AX_ACCESS_DENIED");
    return status === 0 ? value[0] : null;
  }

  const apps = $.NSRunningApplication.runningApplicationsWithBundleIdentifier($(argv[0]));
  if (apps.count !== 1) return "null";
  const app = $.AXUIElementCreateApplication(apps.objectAtIndex(0).processIdentifier);
  const window = attribute(app, "AXFocusedWindow") || attribute(app, "AXMainWindow");
  const document = window && attribute(window, "AXDocument");
  if (!document) return "null";
  return JSON.stringify(ObjC.unwrap(document.isKindOfClass($.NSURL) ? document.absoluteString : document));
}`;

export async function documentLinks(bundleId: string, app: string, base?: string): Promise<Link[]> {
  const location = (await activeDocument(bundleId)) || (await runScript<string | null>(bundleId, documentScript));
  if (location && isAbsolute(location)) return [fileLink(location, app, base)];
  if (location && URL.canParse(location)) {
    const url = new URL(location);
    if (url.protocol === "file:" && !url.hostname) return [fileLink(fileURLToPath(url), app, base)];
    if (bundleId.startsWith("com.microsoft.") && url.protocol === "https:" && !url.username && !url.password) {
      const title = decodeURIComponent(basename(url.pathname)) || url.hostname;
      return [{ kind: "page", app, url: url.href, domain: url.hostname, title, source: title }];
    }
  }
  throw new LinkingError(
    `Could not locate the active file in ${app}. Check that it is saved and its window is active.`,
  );
}
