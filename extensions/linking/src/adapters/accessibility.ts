import { runScript } from "./automation";

// Only adapter code may supply the body. Window values stay data, including URLs and titles.
export function readWindow<T>(bundleId: string, body: string, requireWindow = true): Promise<T | null> {
  return runScript(
    bundleId,
    `
function run(argv) {
  ObjC.import("AppKit");
  ObjC.import("ApplicationServices");
  ObjC.bindFunction("AXUIElementCreateApplication", ["id", ["int"]]);
  ObjC.bindFunction("AXUIElementCopyAttributeValue", ["int", ["id", "id", "id*"]]);
  ObjC.bindFunction("AXUIElementPerformAction", ["int", ["id", "id"]]);

  function attribute(element, name) {
    const value = Ref();
    const status = $.AXUIElementCopyAttributeValue(element, $(name), value);
    if (status === -25211) throw new Error("AX_ACCESS_DENIED");
    return status === 0 ? value[0] : null;
  }

  const apps = $.NSRunningApplication.runningApplicationsWithBundleIdentifier($(argv[0]));
  // JXA can expose NSUInteger as a decimal string.
  if (Number(apps.count) !== 1) return "null";
  const runningApp = apps.objectAtIndex(0);
  const app = $.AXUIElementCreateApplication(runningApp.processIdentifier);
  let window = attribute(app, "AXFocusedWindow") || attribute(app, "AXMainWindow");
  if (!window) {
    const windows = attribute(app, "AXWindows");
    if (windows && Number(windows.count) === 1) window = windows.objectAtIndex(0);
  }
  if (${requireWindow} && !window) return "null";

  function text(node, name) {
    if (!node) return "";
    const value = attribute(node, name);
    if (!value) return "";
    const result = ObjC.unwrap(value.isKindOfClass($.NSURL) ? value.absoluteString : value);
    return typeof result === "string" ? result : "";
  }

  function children(node) {
    const list = node && attribute(node, "AXChildren");
    const result = [];
    if (list) for (let i = 0; i < Math.min(list.count, 100); i++) result.push(list.objectAtIndex(i));
    return result;
  }

  function press(node) {
    if (!node) return false;
    return $.AXUIElementPerformAction(node, $("AXPress")) === 0;
  }

  function copiedLink(board) {
    return {
      url: ObjC.unwrap(board.stringForType($("public.url"))) || ObjC.unwrap(board.stringForType($("public.utf8-plain-text"))) || "",
      title: ObjC.unwrap(board.stringForType($("public.url-name"))) || ""
    };
  }

  // Calendar and some apps expose an item's link only through a Copy action.
  // Keep old formats in native memory, never decode them or send them to Node.
  function withTemporaryClipboard(action, read) {
    const board = $.NSPasteboard.generalPasteboard;
    const before = board.changeCount;
    const previous = $.NSMutableArray.alloc.init;
    const items = board.pasteboardItems;
    for (let i = 0; i < items.count; i++) {
      const item = items.objectAtIndex(i);
      const types = item.types;
      if (types.containsObject($("org.nspasteboard.ConcealedType")) ||
          types.containsObject($("org.nspasteboard.TransientType"))) return null;
      const copy = $.NSPasteboardItem.alloc.init;
      for (let j = 0; j < types.count; j++) {
        const type = types.objectAtIndex(j);
        const data = item.dataForType(type);
        if (!data || data.isNil() || !copy.setDataForType(data, type)) return null;
      }
      previous.addObject(copy);
    }
    if (board.changeCount !== before || action() === false) return null;
    for (let i = 0; i < 30 && board.changeCount === before; i++) delay(0.04);
    const change = board.changeCount;
    if (change === before) return null;
    try {
      return read(board);
    } finally {
      if (board.changeCount === change) {
        board.clearContents;
        if (Number(previous.count)) board.writeObjects(previous);
      }
    }
  }

  return JSON.stringify((() => { ${body} })());
}`,
  );
}
