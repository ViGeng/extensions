import { getSelectedText } from "@raycast/api";
import { Link, LinkingError } from "../link";
import { readApplication } from "./automation";

interface Message {
  id: string;
  subject: string;
  sender: string;
  sent: string | null;
}

export async function mailLinks(): Promise<Link[]> {
  const messages = await readApplication<Message[]>(
    "com.apple.mail",
    `return app.selection().map(message => ({
      id: message.messageId() || "",
      subject: message.subject() || "",
      sender: message.sender() || "",
      sent: message.dateSent() || null
    }));`,
  );
  if (!messages.length) throw new LinkingError("Select a message in Apple Mail first.");
  // A passage can only be attributed to a single message.
  const selection = messages.length === 1 ? (await getSelectedText().catch(() => "")).trim() : "";
  return messages.map(({ id, subject, sender, sent }) => {
    const messageId = id.trim().replace(/^<|>$/g, "");
    if (!messageId) throw new LinkingError("A selected message has no Message-ID. Select a delivered message.");
    const messageSubject = subject.trim() || "No Subject";
    return {
      kind: "mail",
      app: "Mail",
      title: selection || messageSubject,
      subject: messageSubject,
      selection,
      sender:
        sender
          .replace(/\s*<[^>]+>$/, "")
          .trim()
          .replace(/^"|"$/g, "") || sender,
      date: sent ? new Intl.DateTimeFormat("sv-SE").format(new Date(sent)) : "",
      url: `message://%3C${encodeURIComponent(messageId).replaceAll("%40", "@")}%3E`,
    };
  });
}
