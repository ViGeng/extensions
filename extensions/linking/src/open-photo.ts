import { Clipboard, LaunchProps, showHUD } from "@raycast/api";
import { openPhoto, photoFromUrl } from "./adapters/photos";
import { errorMessage } from "./link";

export default async function Command({ launchContext }: LaunchProps) {
  try {
    const photo = launchContext ?? photoFromUrl((await Clipboard.readText())?.trim() || "");
    await openPhoto(photo);
  } catch (error) {
    await showHUD(errorMessage(error));
  }
}
