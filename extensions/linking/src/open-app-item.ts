import { Clipboard, environment, LaunchProps, showHUD } from "@raycast/api";
import { openTrack } from "./adapters/music";
import { openOrganizerItem } from "./adapters/organizer";
import { errorMessage, LinkingError } from "./link";

function copiedContext(text: string) {
  const command = `raycast://extensions/${environment.ownerOrAuthorName}/${environment.extensionName}/open-app-item?`;
  if (!text.startsWith(command)) return;
  try {
    return JSON.parse(new URL(text).searchParams.get("context") || "null");
  } catch {
    return;
  }
}

export default async function Command({ launchContext }: LaunchProps) {
  try {
    const context = launchContext ?? copiedContext((await Clipboard.readText())?.trim() || "");
    if (!context) throw new LinkingError("Copy a Linking URL for a note, event, or Music track first.");
    if (context.kind === "track") await openTrack(context.id);
    else await openOrganizerItem(context);
  } catch (error) {
    await showHUD(errorMessage(error));
  }
}
