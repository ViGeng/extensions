import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import raycast from "./mocks/@raycast/api.js";
import automation from "../dist/test/src/adapters/automation.js";
import accessibility from "../dist/test/src/adapters/accessibility.js";
import { musicLinks, openTrack } from "../dist/test/src/adapters/music.js";

const apple = "com.apple.Music";
const netease = "com.netease.163music";
const song = { title: "A # Song", artist: "Some Artist", address: "", location: "" };
const snapshot = () => ({ focused: [], selected: [], page: [] });

test("Music prefers selected tracks and encodes a local file URL", async (t) => {
  const track = { name: () => song.title, artist: () => song.artist, location: () => "/tmp/Music/A # Song.m4a" };
  const app = { selection: () => [track], currentTrack: () => assert.fail("Selection must take priority") };
  t.mock.method(automation, "readApplication", async (_, body) => runInNewContext(`(() => { ${body} })()`, { app }));
  const ax = t.mock.method(accessibility, "readWindow", async () => assert.fail("File links need no AX access"));
  assert.deepEqual(await musicLinks(apple), [
    { kind: "item", app: "Music", title: "A # Song · Some Artist", url: "file:///tmp/Music/A%20%23%20Song.m4a" },
  ]);
  assert.equal(ax.mock.callCount(), 0);
});

test("Music falls back to the current track and labels a search explicitly", async (t) => {
  const current = { exists: () => true, name: () => song.title, artist: () => song.artist };
  const app = { selection: () => [], currentTrack: () => current };
  t.mock.method(automation, "readApplication", async (_, body) => runInNewContext(`(() => { ${body} })()`, { app }));
  const [link] = await musicLinks(apple);
  assert.equal(link.kind, "search");
  assert.equal(link.title, "Search Apple Music for A # Song · Some Artist");
  assert.equal(new URL(link.url).searchParams.get("term"), "A # Song Some Artist");
});

test("Music uses an exact catalog URL when the track exposes one", async (t) => {
  t.mock.method(automation, "readApplication", async () => [
    { ...song, address: "https://music.apple.com/de/song/example/123" },
  ]);
  const [link] = await musicLinks(apple);
  assert.equal(link.kind, "item");
  assert.equal(link.url, "https://music.apple.com/de/song/example/123");
});

test("Music creates an exact local library link for a valid persistent and database ID", async (t) => {
  t.mock.method(automation, "readApplication", async () => [
    { ...song, persistentId: "AB1234567890CDEF", databaseId: 123 },
  ]);
  const [link] = await musicLinks(apple);
  assert.equal(link.kind, "item");
  const url = new URL(link.url);
  assert.equal(url.pathname, "/test/linking/open-app-item");
  assert.deepEqual(JSON.parse(url.searchParams.get("context")), { kind: "track", id: "AB1234567890CDEF" });
});

test("Music reveals the matching library item without playback and rejects invalid or missing IDs", async (t) => {
  const persistentId = "AB1234567890CDEF";
  const target = {};
  const revealed = [];
  const app = {
    activate() {},
    libraryPlaylists: [{ tracks: { whose: (query) => (query.persistentID === persistentId ? [target] : []) } }],
    reveal: (track) => revealed.push(track),
  };
  const run = t.mock.method(automation, "runOSA", async (_, script, ...argv) =>
    runInNewContext(script + "\nrun(argv)", { Application: () => app, argv }),
  );
  await openTrack(persistentId);
  assert.deepEqual(revealed, [target]);
  await assert.rejects(openTrack("0000000000000000"), /Track not found/);
  const calls = run.mock.callCount();
  await assert.rejects(openTrack('"; doShellScript("anything")'), /invalid/);
  assert.equal(run.mock.callCount(), calls);
});

test("NetEase normalizes a selected song URL and skips accompanying artist links", async (t) => {
  const data = snapshot();
  data.selected = [
    { title: "Artist", url: "https://music.163.com/artist?id=456" },
    { title: "Song", url: "https://music.163.com/#/song?id=123&userid=456" },
    { title: "Song", url: "https://music.163.com/song?id=123" },
  ];
  t.mock.method(accessibility, "readWindow", async () => data);
  assert.deepEqual(await musicLinks(netease), [
    { kind: "item", app: "NetEase Music", title: "Song", url: "https://music.163.com/song?id=123" },
  ]);
});

test("NetEase scans only selected items and document URLs instead of recommendation links", async (t) => {
  const songNode = { AXTitle: "Selected Song", AXURL: "https://music.163.com/song?id=123" };
  const otherSong = { AXTitle: "Recommendation", AXURL: "https://music.163.com/song?id=456" };
  const selectedRow = { AXRole: "AXRow", AXSelected: true, AXChildren: [songNode] };
  const window = { AXRole: "AXWindow", AXChildren: [otherSong, selectedRow] };
  t.mock.method(accessibility, "readWindow", async (_, body) =>
    runInNewContext(`(() => { ${body} })()`, {
      app: {},
      window,
      attribute: (node, name) => node?.[name] ?? null,
      text: (node, name) => node?.[name] || "",
      children: (node) => node?.AXChildren || [],
      ObjC: { unwrap: (value) => value },
    }),
  );
  assert.deepEqual(await musicLinks(netease), [
    { kind: "item", app: "NetEase Music", title: "Selected Song", url: "https://music.163.com/song?id=123" },
  ]);
});

test("NetEase rejects unrelated and credential-bearing URLs and uses short selected text as a labeled search", async (t) => {
  const data = snapshot();
  data.focused = [
    { title: "Wrong host", url: "https://music.163.com.example.org/song?id=123" },
    { title: "Credentials", url: "https://user:pass@music.163.com/song?id=123" },
  ];
  t.mock.method(accessibility, "readWindow", async () => data);
  t.mock.method(raycast, "getSelectedText", async () => "  歌曲 & 艺人  ");
  const [link] = await musicLinks(netease);
  assert.equal(link.kind, "search");
  assert.equal(link.title, "Search NetEase Music for 歌曲 & 艺人");
  assert.equal(link.url, "https://music.163.com/#/search/m/?s=%E6%AD%8C%E6%9B%B2%20%26%20%E8%89%BA%E4%BA%BA&type=1");
});

test("NetEase refuses an ambiguous page and a multiline passage", async (t) => {
  const data = snapshot();
  data.page = [
    { title: "Song A", url: "https://music.163.com/song?id=123" },
    { title: "Song B", url: "https://music.163.com/song?id=456" },
  ];
  t.mock.method(accessibility, "readWindow", async () => data);
  t.mock.method(raycast, "getSelectedText", async () => "song\nartist");
  await assert.rejects(musicLinks(netease), /Open song details/);
});
