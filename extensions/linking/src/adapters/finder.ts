import { getSelectedFinderItems } from "@raycast/api";
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Link, LinkingError } from "../link";
import { readApplication } from "./automation";
import { fileLink } from "./file";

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

  return Promise.all(
    items.map(async ({ path }) => {
      const folder = (await stat(path)).isDirectory();
      return fileLink(path, "Finder", base, folder ? "folder" : "file");
    }),
  );
}
