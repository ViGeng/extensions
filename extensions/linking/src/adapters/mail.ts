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
  return messages.map(({ id, subject, sender, sent }) => {
    const messageId = id.trim().replace(/^<|>$/g, "");
    if (!messageId) throw new LinkingError("A selected message has no Message-ID. Select a delivered message.");
    const title = subject.trim() || "No Subject";
    return {
      kind: "mail",
      app: "Mail",
      title,
      subject: title,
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
