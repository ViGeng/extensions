import { Action, ActionPanel, getPreferenceValues, Icon, List, openExtensionPreferences, Keyboard } from "@raycast/api";
import { useEffect, useState } from "react";
import { codexChats } from "./adapters/codex";
import { formatLinks } from "./format";
import { Link } from "./link";

export default function Command() {
  const settings = getPreferenceValues<Preferences>();
  const [chats, setChats] = useState<Link[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    codexChats().then(setChats, () => setFailed(true));
  }, []);

  return (
    <List isLoading={!chats && !failed} searchBarPlaceholder="Find a local Codex chat by title">
      <List.EmptyView
        title={failed ? "Could Not Read Codex’s Local Title Index" : "No Matching Local Chat"}
        description="Only chats in ~/.codex/session_index.jsonl appear here. For a web chat, use Copy Link in the browser."
      />
      {chats?.map((link) => {
        let markdown: string | undefined;
        try {
          markdown = formatLinks([link], "markdown", settings);
        } catch {
          // A bad custom template should not prevent copying the raw link.
        }
        return (
          <List.Item
            key={link.url}
            title={link.title}
            icon={Icon.Message}
            accessories={[{ text: link.url.slice(-8), tooltip: link.url }]}
            actions={
              <ActionPanel>
                <Action.CopyToClipboard title="Copy Link" content={link.url} />
                {markdown ? (
                  <Action.CopyToClipboard
                    title="Copy Markdown Link"
                    content={markdown}
                    shortcut={Keyboard.Shortcut.Common.Copy}
                  />
                ) : (
                  <Action title="Fix App Item Template" icon={Icon.Gear} onAction={openExtensionPreferences} />
                )}
                <Action.Open title="Open Chat in Codex" target={link.url} />
              </ActionPanel>
            }
          />
        );
      })}
    </List>
  );
}
