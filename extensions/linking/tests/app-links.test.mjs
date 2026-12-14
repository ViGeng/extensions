import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import raycast from "./mocks/@raycast/api.js";
import accessibility from "../dist/test/src/adapters/accessibility.js";
import automation from "../dist/test/src/adapters/automation.js";
import { appStoreLinks, chatLinks, tickTickLinks } from "../dist/test/src/adapters/app-links.js";
import { formatLinks } from "../dist/test/src/format.js";

const chat = "com.openai.codex";
const tick = "com.TickTick.task.mac";
const uuid = "00000000-0000-0000-0000-000000000001";
const task = "1234567890abcdefabcdefab";

function mockWindows(t, ...responses) {
  return t.mock.method(accessibility, "readWindow", async () => responses.shift() ?? null);
}

test("Codex preserves remote host routing and ignores unrelated web and sidebar links", async (t) => {
  const calls = mockWindows(t, [
    { title: "ChatGPT", url: "" },
    { title: "Current", url: `app://-/local/${uuid}?hostId=ssh%3Atest&extra=omit` },
    { title: "Browser", url: "https://chatgpt.com/c/other" },
  ]);
  const [link] = await chatLinks(chat, "ChatGPT");
  assert.equal(link.url, `codex://threads/${uuid}?hostId=ssh%3Atest`);
  assert.equal(link.title, "Current");
  assert.equal(calls.mock.callCount(), 1);
});

test("ChatGPT keeps a private conversation URL, omitting query parameters", async (t) => {
  mockWindows(t, [{ title: "Draft", url: "https://chatgpt.com/g/g-example/c/123-abc?extra=omit" }]);
  const [link] = await chatLinks("com.openai.chat", "ChatGPT");
  assert.equal(link.url, "https://chatgpt.com/g/g-example/c/123-abc");
  assert.equal(formatLinks([link], "markdown", {}), "[Draft](https://chatgpt.com/g/g-example/c/123-abc)");
});

test("ChatGPT accepts a fresh thread link but rejects new chat, settings, and public share routes", async (t) => {
  const invalid = [
    "codex://threads/new",
    "app://-/settings",
    "https://chatgpt.com/share/example",
    "https://example.org/c/123",
  ];
  mockWindows(
    t,
    [],
    null,
    { title: "", url: `codex://threads/${uuid}` },
    ...invalid.flatMap((url) => [[{ url, title: "Window" }], null, null]),
  );
  assert.equal((await chatLinks(chat, "ChatGPT"))[0].url, `codex://threads/${uuid}`);
  for (let i = 0; i < invalid.length; i++) {
    await assert.rejects(chatLinks(chat, "ChatGPT"), /Copy Codex Chat Link/);
  }
});

test("TickTick uses an existing task or note URL without searching text", async (t) => {
  const url = "https://ticktick.com/webapp/#p/inbox/tasks/" + task;
  mockWindows(t, null, { title: "Plan", url });
  const [link] = await tickTickLinks(tick);
  assert.equal(link.url, url);
  assert.equal(link.title, "Plan");
});

test("TickTick looks up a complete selected title as data, and rejects duplicate titles", async (t) => {
  mockWindows(t);
  const title = 'Read "Notes" & check [status]';
  t.mock.method(raycast, "getSelectedText", async () => title);
  const results = [{ id: task, title, kind: "NOTE" }, { title: title + " tomorrow" }];
  t.mock.method(automation, "runOSA", async (_, script, ...argv) => {
    assert.equal(argv[1], title);
    assert.ok(!script.includes(title));
    return runInNewContext(script + "\nrun(argv)", {
      argv,
      Application: () => ({ searchTasks: () => JSON.stringify(results) }),
    });
  });
  const [link] = await tickTickLinks(tick);
  assert.equal(link.url, "https://ticktick.com/webapp/#q/all/tasks/" + task);
  results.push({ ...results[0] });
  await assert.rejects(tickTickLinks(tick), /unique TickTick/);
});

test("The App Store returns a portable product URL and labels search fallbacks", async (t) => {
  mockWindows(
    t,
    [],
    null,
    { title: "Example", url: "https://apps.apple.com/de/app/example/id12345678?mt=12" },
    [],
    null,
    { title: "Music & Notes", url: "" },
    [{ title: "Unrelated", url: "https://example.org/app/id12345678" }],
    null,
    null,
  );
  assert.equal((await appStoreLinks())[0].url, "https://apps.apple.com/app/id12345678");
  const [link] = await appStoreLinks();
  assert.equal(link.kind, "search");
  assert.equal(link.url, "https://apps.apple.com/mac/search?term=Music%20%26%20Notes");
  await assert.rejects(appStoreLinks(), /product page/);
});

test("App Store automation presses only Share and the designated copy destination", async (t) => {
  const share = { AXRole: "AXButton", AXTitle: "Share" };
  const product = { AXIdentifier: "ProductPage" };
  const copy = { AXRole: "AXMenuItem", AXTitle: "Copy Link" };
  const picker = { AXRole: "AXMenu", children: [{ AXRole: "AXMenuItem", AXTitle: "Messages" }, copy] };
  const window = { AXTitle: "Example", children: [product, share] };
  const pressed = [];
  t.mock.method(accessibility, "readWindow", async (_, body) =>
    runInNewContext(`(() => { ${body} })()`, {
      app: { AXFocusedUIElement: picker },
      window,
      text: (node, key) => node[key] ?? "",
      attribute: (node, key) => node[key],
      children: (node) => node?.children || [],
      press: (node) => pressed.push(node),
      delay() {},
      copiedLink() {},
      withTemporaryClipboard: (action) => {
        action();
        return { title: "Example", url: "https://apps.apple.com/app/id12345678" };
      },
    }),
  );
  assert.equal((await appStoreLinks())[0].url, "https://apps.apple.com/app/id12345678");
  assert.deepEqual(pressed, [share, copy]);
});

test("The Codex picker reads only the local title index, keeps renames and rejects invalid IDs", async (t) => {
  const { promises: fs } = await import("node:fs");
  const { codexChats } = await import("../dist/test/src/adapters/codex.js");
  const read = t.mock.method(fs, "readFile", async (path) => {
    assert.ok(path.endsWith("/.codex/session_index.jsonl"));
    return [
      JSON.stringify({ id: uuid, thread_name: "Earlier title" }),
      JSON.stringify({ id: "new", thread_name: "No session ID" }),
      JSON.stringify({ id: uuid, thread_name: "Latest title" }),
      '{"id":',
    ].join("\n");
  });
  assert.deepEqual(await codexChats(), [
    { kind: "item", app: "Codex", title: "Latest title", url: "codex://threads/" + uuid },
  ]);
  assert.equal(read.mock.callCount(), 1);
});

test("macOS can return an application count as text. Multiple instances must remain ambiguous", async (t) => {
  const running = { processIdentifier: 123 };
  const apps = { count: "1", objectAtIndex: () => running };
  const bridge = {
    NSRunningApplication: { runningApplicationsWithBundleIdentifier: () => apps },
    AXUIElementCreateApplication: () => ({ AXMainWindow: { AXTitle: "Window" } }),
    AXUIElementCopyAttributeValue: (node, name, ref) => {
      if (!(name in node)) return -25212;
      ref[0] = node[name];
      return 0;
    },
  };
  t.mock.method(automation, "runScript", async (bundle, script) =>
    JSON.parse(
      runInNewContext(script + "\nrun([bundle])", {
        bundle,
        ObjC: { import() {}, bindFunction() {} },
        $: Object.assign((v) => v, bridge),
        Ref: () => [],
      }),
    ),
  );
  const read = () => accessibility.readWindow("example", "return window.AXTitle;");
  assert.equal(await read(), "Window");
  apps.count = "2";
  assert.equal(await read(), null);
});
