import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import automation from "../dist/test/src/adapters/automation.js";
import accessibility from "../dist/test/src/adapters/accessibility.js";
import { notesLinks, calendarLinks, openOrganizerItem } from "../dist/test/src/adapters/organizer.js";

const noteId = "x-coredata://00000000-0000-0000-0000-000000000001/ICNote/p17";

test("Notes keeps its local ID in an opener link without treating it as a native note UUID", async (t) => {
  t.mock.method(automation, "readApplication", async () => [{ id: noteId, title: "Project Plan" }]);
  const [link] = await notesLinks();
  const url = new URL(link.url);
  assert.equal(url.pathname, "/test/linking/open-app-item");
  assert.deepEqual(JSON.parse(url.searchParams.get("context")), { kind: "note", id: noteId });
  assert.equal(link.title, "Project Plan");
  t.mock.method(automation, "runOSA", async (_, script, bundle, id) => {
    assert.equal(bundle, "com.apple.Notes");
    assert.equal(id, noteId);
    assert.match(script, /app\.show\(note\)/);
    return "opened";
  });
  await openOrganizerItem({ kind: "note", id: noteId });
});

test("Notes handles empty selections and rejects malformed IDs before opening an app", async (t) => {
  t.mock.method(automation, "readApplication", async () => []);
  await assert.rejects(notesLinks(), /Select a note/);
  const open = t.mock.method(automation, "runOSA", async () => "opened");
  await assert.rejects(openOrganizerItem({ kind: "note", id: 'bad " id' }), /Copy a note link/);
  await assert.rejects(openOrganizerItem({ kind: "event", id: "bad\nUID" }), /Open a note or event link/);
  assert.equal(open.mock.callCount(), 0);
});

const event = (id, summary) => `BEGIN:VEVENT\r\nUID:${id}\r\nSUMMARY:${summary}\r\nEND:VEVENT`;

function mockCopy(t, ics, url = "") {
  const copy = { AXMenuItemCmdChar: "c", AXMenuItemCmdModifiers: 0, AXEnabled: true };
  const plainC = { AXMenuItemCmdChar: "c", AXMenuItemCmdModifiers: 8, AXEnabled: true };
  const bar = { children: [plainC, copy] };
  const app = { AXMenuBar: bar };
  const pressed = [];
  t.mock.method(accessibility, "readWindow", async (bundle, body) => {
    assert.equal(bundle, "com.apple.iCal");
    return runInNewContext(`(() => { ${body} })()`, {
      app,
      attribute: (node, key) => node[key] ?? null,
      children: (node) => node.children || [],
      text: (node, key) => String(node[key] ?? ""),
      ObjC: { unwrap: (value) => value },
      $: (value) => value,
      press: (node) => pressed.push(node),
      withTemporaryClipboard: (action, read) => {
        action();
        return read({ stringForType: (type) => (type === "com.apple.ical.ics" ? ics : url) });
      },
    });
  });
  return { copy, pressed };
}

test("Calendar copies through the target app menu and unfolds only event title and UID fields", async (t) => {
  const { copy, pressed } = mockCopy(t, event("uid@example.org", "Planning\\, notes\r\n  and tasks") + "\r\n");
  const [link] = await calendarLinks();
  assert.deepEqual(pressed, [copy]);
  assert.equal(link.title, "Planning, notes and tasks");
  assert.deepEqual(JSON.parse(new URL(link.url).searchParams.get("context")), {
    kind: "event",
    id: "uid@example.org",
  });
});

test("Calendar prefers a native event URL and ignores an unrelated event website URL", async (t) => {
  const native = "ical://ekevent/ABC?method=show&options=more";
  mockCopy(t, event("uid", "Review"), native);
  assert.equal((await calendarLinks())[0].url, native);
  mockCopy(t, event("uid", "Review"), "https://example.org");
  assert.match((await calendarLinks())[0].url, /^raycast:/);
});

test("Calendar refuses stale or non-event clipboard data and malformed event IDs", async (t) => {
  t.mock.method(accessibility, "readWindow", async () => null);
  await assert.rejects(calendarLinks(), /Select an event/);
  mockCopy(t, "Some selected text");
  await assert.rejects(calendarLinks(), /Select an event/);
  mockCopy(t, event("bad\\nUID", "Review"));
  await assert.rejects(calendarLinks(), /no usable Calendar ID/);
});

test("Calendar opens a UID match and refuses ambiguous matches across calendars", async (t) => {
  const matches = [{ summary: "Review" }];
  const shown = [];
  const app = {
    activate() {},
    calendars: () => [
      {
        events: {
          whose:
            ({ uid }) =>
            () =>
              uid === "uid" ? matches : [],
        },
      },
    ],
    show: (item) => shown.push(item),
  };
  t.mock.method(automation, "runOSA", async (_, script, ...argv) =>
    runInNewContext(script + "\nrun(argv)", { Application: () => app, argv }),
  );
  await openOrganizerItem({ kind: "event", id: "uid" });
  assert.deepEqual(shown, [matches[0]]);
  await assert.rejects(openOrganizerItem({ kind: "event", id: "missing" }), /Event not found/);
  matches.push({ summary: "Other copy" });
  await assert.rejects(openOrganizerItem({ kind: "event", id: "uid" }), /more than one calendar/);
  assert.equal(shown.length, 1);
});
