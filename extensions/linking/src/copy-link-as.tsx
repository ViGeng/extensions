import { Action, ActionPanel, getPreferenceValues, Icon, List, openExtensionPreferences } from "@raycast/api";
import { useEffect, useState } from "react";
import { capture } from "./adapters";
import { Format, formatLinks } from "./format";
import { errorMessage, Link } from "./link";

const formats: { id: Format; title: string; icon: Icon }[] = [
  { id: "raw", title: "Native Link", icon: Icon.Link },
  { id: "markdown", title: "Markdown", icon: Icon.Document },
  { id: "page", title: "Original Page URL", icon: Icon.Globe },
  { id: "photoSearch", title: "Photos Search for iPad", icon: Icon.MagnifyingGlass },
];

function preview(text: string) {
  // Keep the preview literal, even if a title or a template contains Markdown images.
  return text.replace(/^/gm, "    ");
}

export default function Command() {
  const settings = getPreferenceValues<Preferences>();
  const [links, setLinks] = useState<Link[]>();
  const [failure, setFailure] = useState<string>();
  useEffect(() => {
    capture(settings.relativeBase).then(setLinks, (error) => setFailure(errorMessage(error)));
  }, [settings.relativeBase]);

  return (
    <List isLoading={!links && !failure} isShowingDetail={!!links} searchBarPlaceholder="Choose a format">
      {failure && <List.EmptyView icon={Icon.ExclamationMark} title="Could Not Copy Link" description={failure} />}
      {links && (
        <List.Section title={links.length === 1 ? links[0].app : `${links.length} items in ${links[0].app}`}>
          {formats.map(({ id, title: formatTitle, icon }) => {
            if (id === "page" && links[0].kind !== "selection") return null;
            if (id === "photoSearch" && links[0].kind !== "photo") return null;
            const title =
              id === "raw" && links[0].kind === "photo"
                ? "Photo Link for Mac"
                : id === "raw" && links.some((link) => link.kind === "search")
                  ? "Links Including Search Results"
                  : formatTitle;
            let text: string | undefined;
            let message = "";
            try {
              text = formatLinks(links, id, settings);
            } catch (error) {
              message = errorMessage(error);
            }
            return (
              <List.Item
                key={id}
                icon={text ? icon : Icon.ExclamationMark}
                title={title}
                detail={<List.Item.Detail markdown={preview(text || message)} />}
                actions={
                  <ActionPanel>
                    {text && <Action.CopyToClipboard title={`Copy ${title}`} content={text} />}
                    <Action title="Configure Templates" icon={Icon.Gear} onAction={openExtensionPreferences} />
                  </ActionPanel>
                }
              />
            );
          })}
        </List.Section>
      )}
    </List>
  );
}
