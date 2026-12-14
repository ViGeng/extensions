import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Link } from "../link";

// Only the explicit picker reads this append-only title index. A chat title
// alone is not enough to identify an active chat in the combined desktop app.
export async function codexChats(): Promise<Link[]> {
  const index = await fs.readFile(join(homedir(), ".codex", "session_index.jsonl"), "utf8");
  const latest = new Map<string, Link>();
  for (const line of index.split("\n")) {
    if (!line) continue;
    try {
      const { id, thread_name: title } = JSON.parse(line);
      if (typeof id !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) continue;
      if (typeof title !== "string" || !title.trim()) continue;
      latest.delete(id);
      latest.set(id, { kind: "item", app: "Codex", title: title.trim(), url: "codex://threads/" + id });
    } catch {
      // The app may still be writing the last line.
    }
  }
  return [...latest.values()].reverse();
}
