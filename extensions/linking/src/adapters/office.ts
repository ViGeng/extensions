import { readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";

function components(url: URL) {
  // SharePoint can prefix direct library paths with a file type and a routing indicator.
  const path = url.pathname.replace(/^\/:\w:\/r\//i, "/");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.some((part) => /[/\\\0]/.test(part) || part === "." || part === "..")) return [];
  return parts;
}

function normalized(value: string) {
  return value.normalize("NFC").toLowerCase();
}

function label(value: string) {
  return normalized(value).replace(/[\s._-]+/g, "");
}

async function folders(path: string) {
  const entries = await readdir(path, { withFileTypes: true }).catch(() => []);
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
}

async function isFile(path: string) {
  return stat(path).then(
    (entry) => entry.isFile(),
    () => false,
  );
}

async function oneDriveCandidates(url: URL, parts: string[]) {
  if (!/\.sharepoint\.(com|de|us|cn)$/i.test(url.hostname) || parts.length < 4) return [];
  const [scope, site, library, ...rest] = parts;
  const cloud = join(homedir(), "Library", "CloudStorage");
  const roots = (await folders(cloud)).filter((name) => /^OneDrive-/i.test(name));
  const paths: string[] = [];
  for (const root of roots) {
    const directory = join(cloud, root);
    if (/^personal$/i.test(scope) && /^Documents$/i.test(library)) {
      const tenant = url.hostname.split(".")[0].replace(/-my$/, "");
      if (label(root) === label("OneDrive-" + tenant)) paths.push(join(directory, ...rest));
    } else if (/^(sites|teams)$/i.test(scope)) {
      // Finder typically names a synced library "Site Name - Documents".
      const names = [library, library.replace(/^Shared Documents$/i, "Documents")];
      for (const folder of await folders(directory)) {
        if (names.some((name) => label(folder) === label(site + "-" + name)))
          paths.push(join(directory, folder, ...rest));
      }
    }
  }
  return paths;
}

export async function localOfficeFile(
  url: URL,
  windowPath: string | undefined,
  { officeWebFolder, officeLocalFolder }: Preferences,
): Promise<string | undefined> {
  const parts = components(url);
  const filename = parts.at(-1);
  if (!filename) return;
  if (windowPath && normalized(basename(windowPath)) === normalized(filename) && (await isFile(windowPath))) {
    return windowPath;
  }

  if (officeWebFolder && officeLocalFolder && URL.canParse(officeWebFolder)) {
    const remote = new URL(officeWebFolder);
    const prefix = components(remote);
    if (
      remote.origin === url.origin &&
      prefix.length > 0 &&
      prefix.length < parts.length &&
      prefix.every((part, i) => normalized(part) === normalized(parts[i]))
    ) {
      const local = officeLocalFolder.replace(/^~(?=\/|$)/, homedir());
      const path = join(local, ...parts.slice(prefix.length));
      return (await isFile(path)) ? path : undefined;
    }
  }

  const matches: string[] = [];
  for (const path of await oneDriveCandidates(url, parts)) {
    if (await isFile(path)) matches.push(path);
  }
  return matches.length === 1 ? matches[0] : undefined;
}
