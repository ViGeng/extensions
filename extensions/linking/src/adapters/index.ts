import { getFrontmostApplication } from "@raycast/api";
import { Link, LinkingError } from "../link";
import { appStoreLinks, chatApps, chatLinks, tickTickApps, tickTickLinks } from "./app-links";
import { browserLinks, browsers } from "./browser";
import { documentApps, documentLinks } from "./document";
import { finderLinks } from "./finder";
import { mailLinks } from "./mail";
import { musicApps, musicLinks } from "./music";
import { calendarLinks, notesLinks } from "./organizer";
import { photoLinks } from "./photos";
import { vscodeApps, vscodeLinks } from "./vscode";

export async function capture(base?: string): Promise<Link[]> {
  const { bundleId, name } = await getFrontmostApplication();
  if (bundleId === "com.apple.finder") return finderLinks(base);
  if (bundleId === "com.apple.mail") return mailLinks();
  if (bundleId === "com.apple.Photos") return photoLinks();
  if (bundleId === "com.apple.Notes") return notesLinks();
  if (bundleId === "com.apple.iCal") return calendarLinks();
  if (bundleId === "com.apple.AppStore") return appStoreLinks();
  if (bundleId && musicApps.has(bundleId)) return musicLinks(bundleId);
  if (bundleId && vscodeApps.has(bundleId)) return vscodeLinks(bundleId);
  if (bundleId && chatApps.has(bundleId)) return chatLinks(bundleId, name);
  if (bundleId && tickTickApps.has(bundleId)) return tickTickLinks(bundleId);
  if (bundleId && documentApps.has(bundleId)) return documentLinks(bundleId, name, base);
  const browser = bundleId && browsers.get(bundleId);
  if (browser) return browserLinks(bundleId, browser);
  throw new LinkingError(`Linking does not support ${name} yet.`);
}
