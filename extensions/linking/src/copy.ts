import { Clipboard, getPreferenceValues, showHUD } from "@raycast/api";
import { capture } from "./adapters";
import { Format, formatLinks } from "./format";
import { errorMessage, LinkingError } from "./link";

export async function copy(format: Format) {
  try {
    const settings = getPreferenceValues<Preferences>();
    const links = await capture(settings.relativeBase);
    const text = formatLinks(links, format, settings);
    await Clipboard.copy(text).catch(() => {
      throw new LinkingError("Could not write to the clipboard. Please try again.");
    });
    const searchCount = links.filter((link) => link.kind === "search").length;
    if (searchCount) {
      await showHUD(
        links.length === 1 ? "Copied a search link" : `Copied ${links.length} links, including ${searchCount} searches`,
      );
      return;
    }
    const label = format === "markdown" ? "Markdown link" : "link";
    const target = links[0].kind === "selection" ? " for selection" : links[0].kind === "page" ? " for page" : "";
    await showHUD(links.length === 1 ? `Copied ${label}${target}` : `Copied ${links.length} ${label}s`);
  } catch (error) {
    await showHUD(errorMessage(error));
  }
}
