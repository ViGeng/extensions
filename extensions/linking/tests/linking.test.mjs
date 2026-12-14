import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import raycast from "./mocks/@raycast/api.js";
import automation from "../dist/test/src/adapters/automation.js";
import { documentApps, documentLinks } from "../dist/test/src/adapters/document.js";
import { mailLinks } from "../dist/test/src/adapters/mail.js";
import { photoLinks, photoFromUrl, openPhoto } from "../dist/test/src/adapters/photos.js";
import { formatLinks } from "../dist/test/src/format.js";

test("QuickTime uses its saved document before window metadata and handles unsaved recordings", async (t) => {
  const bundle = "com.apple.QuickTimePlayerX";
  assert.ok(documentApps.has(bundle));
  let path = "/tmp/Movie #1.mp4";
  t.mock.method(automation, "runOSA", async (language, script, app) => {
    assert.equal(language, "AppleScript");
    assert.equal(app, bundle);
    assert.match(script, /file of document of front window/);
    return path;
  });
  const window = t.mock.method(automation, "runScript", async () => null);
  const links = await documentLinks(bundle, "QuickTime Player");
  assert.equal(links[0].url, "file:///tmp/Movie%20%231.mp4");
  assert.equal(window.mock.callCount(), 0);
  path = "";
  await assert.rejects(documentLinks(bundle, "QuickTime Player"), /saved movie or audio file/);
  assert.equal(window.mock.callCount(), 1);
});

const mail = { id: "<123@example.org>", subject: "Meeting", sender: "Sam", sent: null };
const url = "message://%3C123@example.org%3E";

test("Mail uses the passage as one escaped label and keeps the original subject and URL", async (t) => {
  t.mock.method(automation, "readApplication", async () => [mail]);
  t.mock.method(raycast, "getSelectedText", async () => " Bring [notes]\r\ntomorrow ");
  const links = await mailLinks();
  assert.equal(formatLinks(links, "markdown", {}), `[Bring \\[notes\\] tomorrow](${url})`);
  assert.equal(formatLinks(links, "markdown", { mailTemplate: "{subject}" }), "Meeting");
  assert.equal(formatLinks(links, "raw", {}), url);
});

test("Mail falls back to subjects for missing text and multiple messages", async (t) => {
  const messages = [mail];
  t.mock.method(automation, "readApplication", async () => messages);
  assert.equal(formatLinks(await mailLinks(), "markdown", {}), `[Meeting](${url})`);
  messages.push({ ...mail, subject: "Travel" });
  t.mock.method(raycast, "getSelectedText", async () => "Unrelated");
  assert.deepEqual(
    (await mailLinks()).map((link) => link.title),
    ["Meeting", "Travel"],
  );
});

const photo = { id: "00000000-0000-0000-0000-000000000001/L0/001", filename: "A & B #2.HEIC", taken: 1700000000000 };
const item = {
  id: () => photo.id,
  filename: () => photo.filename,
  name: () => null,
  date: () => new Date(photo.taken),
};

test("An album-scoped selection resolves to a library item and round-trips through both link formats", async (t) => {
  const app = { selection: () => [{}], mediaItems: { byId: (id) => (id === photo.id ? item : undefined) } };
  const Automation = { getDisplayString: () => `app.albums.byId("album").mediaItems.byId("${photo.id}")` };
  t.mock.method(automation, "readApplication", async (_, body) =>
    runInNewContext(`(() => { ${body} })()`, { app, Automation }),
  );
  const links = await photoLinks();
  const raw = formatLinks(links, "raw", {});
  assert.deepEqual(photoFromUrl(raw), photo);
  assert.equal(formatLinks(links, "markdown", {}), `[${photo.filename}](${raw})`);
  assert.equal(formatLinks(links, "photoSearch", {}), "photos-navigation://search?searchTerm=A%20%26%20B%20%232");
});

test("Photos prefers the ID and only opens a unique filename and time match on another Mac", async (t) => {
  const local = { exists: () => true };
  const results = [
    { ...item, date: () => new Date(0) },
    { ...item, filename: () => "other.jpg" },
  ];
  const opened = [];
  const app = {
    activate() {},
    mediaItems: { byId: () => local },
    search: () => results,
    spotlight: (target) => opened.push(target),
  };
  t.mock.method(automation, "runOSA", async (_, script, ...argv) =>
    runInNewContext(script + "\nrun(argv)", { Application: () => app, argv }),
  );
  await openPhoto(photo);
  local.exists = () => false;
  await assert.rejects(openPhoto(photo), /not found/);
  results.push(item);
  await openPhoto(photo);
  results.push({ ...item });
  await assert.rejects(openPhoto(photo), /Multiple photos/);
  assert.deepEqual(opened, [local, item]);
});

test("Invalid photo links never launch Photos", async (t) => {
  const run = t.mock.method(automation, "runOSA", async () => "opened");
  await assert.rejects(openPhoto(photoFromUrl("https://example.org")), /Copy a Mac photo link/);
  await assert.rejects(openPhoto({ ...photo, id: "bad id" }), /Copy a Mac photo link/);
  assert.equal(run.mock.callCount(), 0);
});
