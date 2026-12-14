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

export async function runScript<T>(bundleId: string, script: string): Promise<T> {
  const result = await runOSA("JavaScript", script, bundleId);
  return JSON.parse(result);
}

// Only adapter code runs here. The app returns its data as output, never as script source.
export async function runOSA(
  language: "JavaScript" | "AppleScript",
  script: string,
  bundleId: string,
  ...args: string[]
): Promise<string> {
  try {
    const { stdout } = await execute("/usr/bin/osascript", ["-l", language, "-e", script, bundleId, ...args], {
      timeout: 10000,
    });
    return stdout.replace(/\n$/, "");
  } catch (error) {
    // Node includes the script source in the exception message, including any error codes it handles.
    const detail = error instanceof Error && "stderr" in error ? String(error.stderr) : String(error);
    if (detail.includes("AX_ACCESS_DENIED")) {
      throw new LinkingError("Allow Raycast in System Settings > Privacy & Security > Accessibility.");
    }
    if (/-1743|not authorized/i.test(detail)) {
      throw new LinkingError("Allow Raycast to control this app in System Settings > Privacy & Security > Automation.");
    }
    throw new LinkingError("Could not read the active window. Check Raycast’s Automation access and try again.");
  }
}
