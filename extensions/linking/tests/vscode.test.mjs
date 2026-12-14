import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { test } from "node:test";
import accessibility from "../dist/test/src/adapters/accessibility.js";
import { vscodeApps, vscodeLinks } from "../dist/test/src/adapters/vscode.js";

function metadata(t, items, window) {
  t.mock.method(accessibility, "readWindow", async () => window);
  t.mock.method(fs, "readdir", async () =>
    items.map((_, i) => ({ name: i.toString(16).padStart(32, "0"), isDirectory: () => true })),
  );
  const read = t.mock.method(fs, "readFile", async (path) => {
    assert.ok(path.endsWith("/workspace.json"));
    const id = parseInt(path.split("/").at(-2), 16);
    return JSON.stringify(items[id]);
  });
  t.mock.method(fs, "stat", async (path) => ({
    isFile: () => path.endsWith(".code-workspace"),
    isDirectory: () => !path.endsWith(".code-workspace"),
  }));
  return read;
}

test("VS Code matches the project title and editor path, escaping punctuation in the folder URL", async (t) => {
  metadata(t, [{ folder: "file:///work/My%20%231%20Project" }, { folder: "file:///other/My%20%231%20Project" }], {
    title: "notes.md — My #1 Project",
    document: "file:///work/My%20%231%20Project/docs/notes.md",
  });
  const [link] = await vscodeLinks("com.microsoft.VSCode");
  assert.equal(link.title, "My #1 Project");
  assert.equal(link.url, "vscode://file/work/My%20%231%20Project/");
});

test("VS Code rejects ambiguous names and folder prefixes that do not contain the editor", async (t) => {
  const window = {
    title: "report.md — project",
    document: "file:///work/project-other/report.md",
  };
  metadata(t, [{ folder: "file:///work/project" }, { folder: "file:///other/project" }], window);
  await assert.rejects(vscodeLinks("com.microsoft.VSCode"), /identify one local VS Code project/);
  window.document = "";
  await assert.rejects(vscodeLinks("com.microsoft.VSCode"), /identify one local VS Code project/);
});

test("VS Code links the saved workspace file without reading its settings", async (t) => {
  const read = metadata(t, [{ workspace: "file:///work/Team.code-workspace" }], {
    title: "● report.md — Team (Workspace)",
    document: "file:///separate-root/report.md",
  });
  const [link] = await vscodeLinks("com.microsoft.VSCode");
  assert.equal(link.url, "vscode://file/work/Team.code-workspace");
  assert.equal(read.mock.callCount(), 1);
});

test("VS Code Insiders uses its own scheme and storage", async (t) => {
  const read = metadata(t, [{ folder: "file:///work/project" }], {
    title: "project",
    document: "",
  });
  assert.ok(vscodeApps.has("com.microsoft.VSCodeInsiders"));
  const [link] = await vscodeLinks("com.microsoft.VSCodeInsiders");
  assert.equal(link.url, "vscode-insiders://file/work/project/");
  assert.ok(read.mock.calls[0].arguments[0].includes("Code - Insiders/User/workspaceStorage/"));
});

test("VS Code does not turn a remote workspace or a renamed title into a local project guess", async (t) => {
  const window = { title: "file.ts — project [SSH: server] — Visual Studio Code", document: "" };
  metadata(
    t,
    [{ folder: "file:///work/project" }, { folder: "vscode-remote://ssh-remote+server/work/project" }],
    window,
  );
  await assert.rejects(vscodeLinks("com.microsoft.VSCode"), /identify one local VS Code project/);
  window.title = "My custom editor title";
  await assert.rejects(vscodeLinks("com.microsoft.VSCode"), /identify one local VS Code project/);
});
