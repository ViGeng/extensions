import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Link, LinkingError } from "../link";
import { readWindow } from "./accessibility";

const editors = new Map([
  ["com.microsoft.VSCode", { app: "Visual Studio Code", data: "Code", scheme: "vscode" }],
  [
    "com.microsoft.VSCodeInsiders",
    { app: "Visual Studio Code Insiders", data: "Code - Insiders", scheme: "vscode-insiders" },
  ],
]);

export const vscodeApps = new Set(editors.keys());

type Project = { path: string; workspace: boolean };

function localPath(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  if (isAbsolute(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "file:" && !url.hostname && !url.search && !url.hash) return fileURLToPath(url);
  } catch {
    // VS Code can expose an empty or non-file editor URI.
  }
}

async function projects(data: string): Promise<Project[]> {
  const storage = join(homedir(), "Library/Application Support", data, "User/workspaceStorage");
  const entries = await fs.readdir(storage, { withFileTypes: true }).catch(() => []);
  const result = new Map<string, Project>();
  // Read only VS Code's path metadata. The state database and settings can contain unrelated private data.
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^[\da-f]{32}$/i.test(entry.name)) continue;
    try {
      const metadata = JSON.parse(await fs.readFile(join(storage, entry.name, "workspace.json"), "utf8"));
      const workspace = typeof metadata.workspace === "string";
      const path = localPath(workspace ? metadata.workspace : metadata.folder);
      if (path && (!workspace || path.endsWith(".code-workspace"))) result.set(path, { path, workspace });
    } catch {
      // Stale storage entries may no longer have a workspace descriptor.
    }
  }
  return [...result.values()];
}

function contains(folder: string, file: string) {
  const path = relative(folder, file);
  return path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path);
}

export async function vscodeLinks(bundleId: string): Promise<Link[]> {
  const editor = editors.get(bundleId);
  if (!editor) throw new LinkingError("This VS Code edition is not supported.");
  const window = await readWindow<{ title: string; document: string }>(
    bundleId,
    'return { title: text(window, "AXTitle"), document: text(window, "AXDocument") };',
  );
  if (!window) throw new LinkingError("Open a local folder or saved workspace in VS Code first.");
  const document = localPath(window.document);
  const titleParts = window.title.split(" — ").map((part) => part.trim());
  // The first default title segment is the active editor. It cannot identify the project.
  if (document) titleParts.shift();
  const candidates = (await projects(editor.data)).filter((project) => {
    const name = basename(project.path, project.workspace ? ".code-workspace" : undefined);
    const named = titleParts.includes(name) || (project.workspace && titleParts.includes(name + " (Workspace)"));
    return named && (project.workspace || !document || contains(project.path, document));
  });
  const valid = [];
  for (const project of candidates) {
    const stat = await fs.stat(project.path).catch(() => undefined);
    if (project.workspace ? stat?.isFile() : stat?.isDirectory()) valid.push(project);
  }
  if (valid.length !== 1) {
    throw new LinkingError(
      "Could not identify one local VS Code project. Use the default window title and open a saved file in the project.",
    );
  }
  const project = valid[0];
  // VS Code documents this URL format for both project folders and saved workspace files.
  const path = pathToFileURL(project.path).pathname + (project.workspace ? "" : "/");
  return [{ kind: "item", app: editor.app, title: basename(project.path), url: `${editor.scheme}://file${path}` }];
}
