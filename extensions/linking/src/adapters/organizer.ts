import { environment } from "@raycast/api";
import { Link, LinkingError } from "../link";
import { readApplication, runOSA } from "./automation";
import { readWindow } from "./accessibility";

const notesBundle = "com.apple.Notes";
const notesId = /^x-coredata:\/\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\/ICNote\/p\d+$/i;
const extensionUrl = `raycast://extensions/${environment.ownerOrAuthorName}/${environment.extensionName}`;

type Note = { id: string; title: string };

export async function notesLinks(): Promise<Link[]> {
  const notes = await readApplication<Note[]>(
    notesBundle,
    `return app.selection().map(note => ({ id: note.id(), title: note.name() || "" }));`,
  );
  if (!notes.length) throw new LinkingError("Select a note in Apple Notes first.");
  return notes.map(({ id, title }) => {
    if (!notesId.test(id)) throw new LinkingError("Notes did not provide a usable local note ID.");
    return {
      kind: "item",
      app: "Notes",
      title: title.trim() || "Untitled Note",
      url: `${extensionUrl}/open-app-item?context=${encodeURIComponent(JSON.stringify({ kind: "note", id }))}`,
    };
  });
}

// The AppleScript ID is local to this Mac. Native cross-device note links use a different UUID.
export async function openNote(id: unknown): Promise<void> {
  if (typeof id !== "string" || !notesId.test(id)) throw new LinkingError("Copy a note link from Linking first.");
  const result = await runOSA(
    "JavaScript",
    `function run(argv) {
      const app = Application(argv[0]);
      app.activate();
      const note = app.notes.byId(argv[1]);
      if (!note.exists()) return "missing";
      app.show(note);
      return "opened";
    }`,
    notesBundle,
    id,
  );
  if (result !== "opened") throw new LinkingError("Note not found on this Mac. Check the Notes account and sync.");
}

const calendarBundle = "com.apple.iCal";

type CalendarClipboard = { ics: string; url: string };

function calendarEventUrl(text: string): string | undefined {
  try {
    const url = new URL(text.trim());
    if (
      url.protocol === "ical:" &&
      url.hostname === "ekevent" &&
      url.pathname.length > 1 &&
      !url.username &&
      !url.password
    ) {
      return url.href;
    }
  } catch {
    // Calendar did not place a native event URL on the pasteboard.
  }
}

function unescapeCalendar(text: string) {
  return text.replace(/\\([\\,;nN])/g, (_, value: string) => (/[nN]/.test(value) ? "\n" : value));
}

function calendarItems(ics: string): { id: string; title: string }[] {
  if (ics.length > 2_000_000) throw new LinkingError("Select fewer Calendar events and try again.");
  const lines = ics.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const events: { id: string; title: string }[] = [];
  let fields: Map<string, string> | undefined;
  let depth = 0;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      if (fields) throw new LinkingError("Could not read the selected Calendar events.");
      fields = new Map();
      depth = 0;
    } else if (line === "END:VEVENT") {
      const id = fields?.get("UID") || "";
      if (!id || id.length > 2048 || /\p{Cc}/u.test(id)) {
        throw new LinkingError("The selected event has no usable Calendar ID.");
      }
      events.push({ id, title: fields?.get("SUMMARY")?.trim() || "Untitled Event" });
      fields = undefined;
    } else if (fields) {
      if (line.startsWith("BEGIN:")) depth++;
      else if (line.startsWith("END:")) depth--;
      else if (!depth) {
        const separator = line.indexOf(":");
        if (separator < 0) continue;
        const name = line.slice(0, separator).split(";")[0].toUpperCase();
        if (name !== "UID" && name !== "SUMMARY") continue;
        if (fields.has(name)) throw new LinkingError("Could not read the selected Calendar events.");
        fields.set(name, unescapeCalendar(line.slice(separator + 1)));
      }
    }
  }
  if (fields) throw new LinkingError("Could not read the selected Calendar events.");
  return events;
}

export async function calendarLinks(): Promise<Link[]> {
  const copied = await readWindow<CalendarClipboard>(
    calendarBundle,
    `const menuBar = attribute(app, "AXMenuBar");
     if (!menuBar) return null;
     const pending = children(menuBar);
     let copyItem = null;
     for (let count = 0; pending.length && count < 400; count++) {
       const node = pending.shift();
       if (text(node, "AXMenuItemCmdChar").toLowerCase() === "c" &&
           Number(ObjC.unwrap(attribute(node, "AXMenuItemCmdModifiers"))) === 0 &&
           !!ObjC.unwrap(attribute(node, "AXEnabled"))) {
         copyItem = node;
         break;
       }
       pending.push(...children(node));
     }
     if (!copyItem) return null;
     return withTemporaryClipboard(() => press(copyItem), board => ({
       ics: ObjC.unwrap(board.stringForType($("com.apple.ical.ics"))) || "",
       url: ObjC.unwrap(board.stringForType($("public.url"))) || ""
     }));`,
  );
  if (!copied) throw new LinkingError("Select an event in Calendar, finish editing it, and try again.");
  const events = calendarItems(copied.ics);
  const nativeUrl = calendarEventUrl(copied.url);
  if (!events.length && nativeUrl) return [{ kind: "item", app: "Calendar", title: "Calendar Event", url: nativeUrl }];
  if (!events.length)
    throw new LinkingError("Select an event in Calendar first. Text selections cannot identify an event.");
  return events.map(({ id, title }) => ({
    kind: "item",
    app: "Calendar",
    title,
    url:
      events.length === 1 && nativeUrl
        ? nativeUrl
        : `${extensionUrl}/open-app-item?context=${encodeURIComponent(JSON.stringify({ kind: "event", id }))}`,
  }));
}

async function openCalendarEvent(id: string) {
  const status = await runOSA(
    "JavaScript",
    `function run(argv) {
      const app = Application(argv[0]);
      app.activate();
      const found = [];
      for (const calendar of app.calendars()) {
        const matches = calendar.events.whose({ uid: argv[1] })();
        for (const event of matches) found.push(event);
        if (found.length > 1) return "ambiguous";
      }
      if (!found.length) return "missing";
      app.show(found[0]);
      return "opened";
    }`,
    calendarBundle,
    id,
  );
  if (status === "ambiguous")
    throw new LinkingError("This event appears in more than one calendar. Open it in Calendar.");
  if (status !== "opened") throw new LinkingError("Event not found. Check the Calendar account and sync.");
}

export async function openOrganizerItem(context: unknown): Promise<void> {
  if (!context || typeof context !== "object") throw new LinkingError("Open a note or event link created by Linking.");
  const { kind, id } = context as { kind?: unknown; id?: unknown };
  if (kind === "note") return openNote(id);
  if (kind === "event" && typeof id === "string" && id.length > 0 && id.length <= 2048 && !/\p{Cc}/u.test(id)) {
    return openCalendarEvent(id);
  }
  throw new LinkingError("Open a note or event link created by Linking.");
}
