import { getSelectedFinderItems } from "@raycast/api";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Link, LinkingError } from "../link";
import { readApplication } from "./automation";

export async function finderLinks(base?: string): Promise<Link[]> {
  const items = await getSelectedFinderItems();
  if (!items.length) {
    const url = await readApplication<string | null>(
      "com.apple.finder",
      "return app.insertionLocation().url() || null;",
    );
    if (!url?.startsWith("file:")) throw new LinkingError("Open a folder in Finder or select an item.");
    items.push({ path: fileURLToPath(url) });
  }

  const root = base?.replace(/^~(?=\/|$)/, homedir()) || homedir();
  return Promise.all(
    items.map(async ({ path }): Promise<Link> => {
      const filename = basename(path) || "/";
      const relativePath = relative(root, path) || ".";
      const folder = (await stat(path)).isDirectory();
      return {
        kind: folder ? "folder" : "file",
        title: filename,
        app: "Finder",
        filename,
        absolutePath: path,
        relativePath,
        relativeUrl: relativePath.split("/").map(encodeURIComponent).join("/"),
        url: pathToFileURL(path).href,
      };
    }),
  );
}
