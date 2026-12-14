import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { LinkingError } from "../link";

const execute = promisify(execFile);

export function readApplication<T>(bundleId: string, body: string): Promise<T> {
  return runScript(
    bundleId,
    `
    function run(argv) {
      const app = Application(argv[0]);
      if (!app.running()) throw new Error("Application closed");
      return JSON.stringify((() => { ${body} })());
    }`,
  );
}

// Only adapter code runs here. Selected text and titles travel as JSON, never as script source.
export async function runScript<T>(bundleId: string, script: string): Promise<T> {
  try {
    const { stdout } = await execute("/usr/bin/osascript", ["-l", "JavaScript", "-e", script, bundleId], {
      timeout: 10000,
    });
    return JSON.parse(stdout);
  } catch (error) {
    if (error instanceof Error && "stderr" in error && String(error.stderr).includes("AX_ACCESS_DENIED")) {
      throw new LinkingError("Allow Raycast in System Settings > Privacy & Security > Accessibility.");
    }
    if (error instanceof Error && /-1743|not authorized/i.test(error.message)) {
      throw new LinkingError("Allow Raycast to control this app in System Settings → Privacy & Security → Automation.");
    }
    throw new LinkingError("Could not read the active window. Check Raycast’s Automation access and try again.");
  }
}
