import { getFrontmostApplication } from "@raycast/api";
import { Link, LinkingError } from "../link";
import { browserLinks, browsers } from "./browser";
import { documentApps, documentLinks } from "./document";
import { finderLinks } from "./finder";
import { mailLinks } from "./mail";

export async function capture(base?: string): Promise<Link[]> {
  const { bundleId, name } = await getFrontmostApplication();
  if (bundleId === "com.apple.finder") return finderLinks(base);
  if (bundleId === "com.apple.mail") return mailLinks();
  if (bundleId && documentApps.has(bundleId)) return documentLinks(bundleId, name, base);
  const browser = bundleId && browsers.get(bundleId);
  if (browser) return browserLinks(bundleId, browser);
  throw new LinkingError(`Linking does not support ${name} yet.`);
}
