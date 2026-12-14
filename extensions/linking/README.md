# Linking

Linking copies a link to the current item on macOS. Open a movie in QuickTime Player, select a picture in Photos, or highlight a passage in Apple Mail or a browser, then run the same Raycast command. The default templates produce Markdown for notes in Obsidian and VS Code.

## Copy a link

| Command              | What it does                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------- |
| Copy Link            | It copies the item URL. Some apps need a Raycast link or a labeled search link.             |
| Copy Markdown Link   | It applies the template for the current item and copies plain Markdown.                     |
| Copy Link as…        | It previews the output and offers extra formats for web selections and Photos.              |
| Open Photo Link      | It opens a Mac photo link. Run it directly to use a link from the clipboard.                |
| Open App Link        | It opens a Linking URL for Music, Notes, or Calendar. Run it directly to use the clipboard. |
| Copy Codex Chat Link | It lets you choose a local Codex chat by title and copy its link or Markdown.               |

Assign hotkeys to the first two commands in Raycast Settings to copy without opening a picker. The first request for an app may prompt you to grant Raycast access in **System Settings > Privacy & Security > Automation**.

## What gets linked

- **Finder** uses a `file://` URL for each selected file or folder. When nothing is selected, Linking uses the current Finder folder. Moving or renaming a file can break its link.
- **Preview** uses the document in the front window, even when macOS omits the window’s document URL. The link opens the PDF or image without specifying a page or annotation.
- **Microsoft Word, Excel, and PowerPoint** prefer the local file for the active document, workbook, or presentation. Local links use the File template. If Linking cannot identify a single local file, it keeps the HTTPS address supplied by Office and uses the Webpage template.
- **QuickTime Player** uses the saved movie or audio file in the front window. Save new recordings first. The link opens the file without a playback position.
- **TextEdit, Pages, Numbers, and Keynote** use the same file template as Preview. Linking reads the active window’s document URL through macOS Accessibility. If prompted, allow Raycast in **System Settings > Privacy & Security > Accessibility**. A window must expose a saved local file.
- **Apple Mail** uses each selected message’s Message-ID to create a `message://` link. Select a passage in one message to use it as the Markdown label. The link opens the whole message without highlighting the passage.
- **Apple Photos** links to selected photos and videos in the open library. The Markdown label uses the title or, if blank, the filename.
- **Safari, Chrome, Edge, Brave, and Arc** use the active HTTP or HTTPS tab in the front window. Select page text to link to a [text fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Text_fragments). Linking builds the fragment locally from the selected text. Long or multiline selections use the beginning and end of the passage. Repeated or edited text can prevent an exact match.
- **Other apps** show an unsupported-app notice. Linking leaves the clipboard unchanged when it cannot identify a target.

Multiple selections produce one URL per line or a Markdown bullet list. Linking prepares the entire selection before copying it.

Preview, QuickTime Player, and Microsoft Office may ask you to let Raycast control the app. If the app supplies no path, Linking checks the active window through Accessibility. Save new documents before copying a link.

### Music, the App Store, and productivity apps

Use **Copy Link**, **Copy Markdown Link**, or **Copy Link as…** with the app in front. A search link opens results and can match more than one item. Linking identifies searches in the copy notification and default Markdown label.

| App                            | What to select                                                                  | What opens                                                                                                                                                                                                                                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple Music                    | Select tracks or leave the selection empty to use the current track.            | Linking uses an exposed catalog URL, a local audio file, or a link that reveals the track in this Mac’s Music library. If none is available, it searches by title and artist.                                                                                                                   |
| NetEase Music                  | Select a song or open its detail page.                                          | An exposed NetEase URL opens the item. When the app hides the URL, highlight a short song title to get a search link.                                                                                                                                                                           |
| Mac App Store                  | Open the app’s product page.                                                    | Linking uses the product URL or the Share menu’s Copy Link action. If only the product title is available, it offers a search link.                                                                                                                                                             |
| Apple Notes                    | Select one or more notes.                                                       | A Raycast link opens the original note on this Mac using its local Notes ID.                                                                                                                                                                                                                    |
| Apple Calendar                 | Select an event and finish editing before copying.                              | Linking reads the event from Calendar’s Copy action. It prefers a native event URL, then looks up the event UID through Raycast. Repeated events may open the series. Ambiguous matches are refused.                                                                                            |
| TickTick                       | Open a task or note. If no item URL is available, highlight the complete title. | Linking uses the app’s link or searches TickTick locally for one exact title match. Use TickTick’s own Copy Link if multiple items have the same title.                                                                                                                                         |
| Visual Studio Code or Insiders | Open a local folder or a saved `.code-workspace` with the default window title. | A [VS Code URL](https://code.visualstudio.com/docs/configure/command-line#_opening-vs-code-with-urls) opens the project. Linking matches the title and available editor path against local workspace metadata. Remote projects, custom data directories, and ambiguous matches are unsupported. |

Keep **Open App Link** enabled for Raycast links. When an editor blocks `raycast://`, copy the full URL and run the opener directly. The first request may prompt for Automation or Accessibility access for Raycast.

### ChatGPT and Codex

Open a saved conversation. Linking checks the active document URL and the app’s copy-link control. In the current desktop app, it can also try [Copy Chat Deep Link](https://learn.chatgpt.com/docs/reference/commands) with the default shortcut ⌘⌥L while the app is active. Availability varies by chat type and app version. Linking never requests a public share.

- For local Codex chats, use **Copy Codex Chat Link** if automatic capture fails. This command lists the titles in `~/.codex/session_index.jsonl`. It reads no transcripts. Enter copies the link and ⌘⇧C copies Markdown. The destination Mac needs access to the same local session.
- For ChatGPT conversations without an exposed desktop URL, open the conversation in a supported browser and run **Copy Link**. The conversation remains private to accounts that already have access.

### Open a photo on another device

Select one or more items in Photos, then run **Copy Link** or **Copy Markdown Link**. On a Mac, clicking the link runs **Open Photo Link** through Raycast. Both Macs need Linking installed and enabled. Allow Raycast to control Photos when prompted. If an editor blocks `raycast://` links, copy the URL and run **Open Photo Link** directly.

Photos can assign [different IDs on different devices](https://developer.apple.com/documentation/photos/phcloudidentifier). Linking tries the local ID first. If that ID is missing, it searches the open library and opens an item only when one result matches both the original filename and capture time. A changed timestamp, incomplete sync, or duplicate can prevent a match.

For iPad, choose **Copy Link as… > Photos Search for iPad**. This link searches Photos for the filename without its extension. Search results depend on the device’s Photos index and may include other items. The search URL is undocumented and may vary by iPadOS version. To include both options in a note, set **Apple Photos Template** to `[{title}]({url}) · [Search on iPad]({searchUrl})`.

### Synced Office files

When Office returns a web address, Linking first checks the active window for a local file with the same name. For SharePoint, it also checks standard OneDrive folders under `~/Library/CloudStorage`. It matches the site and library names and the file’s path inside the library. For a personal OneDrive for Business library, it matches the organization and the path under Documents.

If your library uses a different name or a Finder shortcut, you can map one folder in **Raycast Settings > Extensions > Linking**. This mapping takes priority over automatic folder matching.

1. Set **Office Web Folder** to the direct folder URL, such as `https://example.sharepoint.com/sites/Research/Shared%20Documents`. Omit query parameters and sharing links.
2. Set **Office Local Folder** to the matching folder in Finder. Linking checks the same subpath beneath that folder the next time you copy a link.

Linking checks file metadata locally. It does not read document contents, create sharing links, or change permissions.

## Customize Markdown

Open **Raycast Settings > Extensions > Linking**. Each template has a working default. Type `\n` for a line break. Every template accepts `{title}`, `{url}`, and `{app}`.

| Template      | Default                                                   | Additional fields                                                                      |
| ------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| File          | `[{filename}]({url})`                                     | `{filename}`, `{absolutePath}`, `{relativePath}`, `{relativeUrl}`                      |
| Folder        | `[{filename}]({url})`                                     | `{filename}`, `{absolutePath}`, `{relativePath}`, `{relativeUrl}`                      |
| Apple Mail    | `[{title}]({url})`                                        | `{subject}`, `{selection}`, `{sender}`, `{date}`                                       |
| Apple Photos  | `[{title}]({url})`                                        | `{filename}`, `{searchUrl}`                                                            |
| App Item      | `[{title}]({url})`                                        | Music, App Store, Notes, Calendar, TickTick, VS Code, and chats use the common fields. |
| Webpage       | `[{title}]({url})`                                        | `{domain}`, `{source}`                                                                 |
| Web Selection | `> {selection} -- [Quoted from {source}]({highlightUrl})` | `{selection}`, `{highlightUrl}`, `{domain}`, `{source}`                                |

### Web quotations

The default template puts a clickable source at the end of the quote. For example, a selection from a GitHub repository produces Markdown like this.

```markdown
> This is a sample passage. -- [Quoted from owner/repo](https://github.com/owner/repo#:~:text=This%20is%20a%20sample%20passage.)
```

The `{source}` field uses `owner/repo` for GitHub repositories and the page title elsewhere. If the title is empty or longer than 80 characters, it uses the hostname. Use `{title}` to keep a long title or `{domain}` for a shorter citation.

Browsers can skip a highlight when a selection ends halfway through a word. For longer selections, Linking includes a second, overlapping match using words inside the selection. The quoted text stays unchanged. For short passages, select whole words for the most reliable match. Copy the passage again to update an existing link.

To make the selected words themselves clickable, set **Web Selection Template** to `[{selection}]({highlightUrl})`. Use `{url}` instead of `{highlightUrl}` to cite the original page. A line starting with `> {selection}` keeps each line of a passage inside the quote.

### Email references

Use `{title}` for the selected text, with the subject as a fallback. Multiple messages always use their subjects. If you previously set a custom template with `{subject}`, switch to `[{title}]({url})` to use selected text. The `{selection}` field is empty when there is no passage.

For a dated email reference, try `[{subject}]({url}) · {sender} · {date}`. The date uses the message’s local sent date in YYYY-MM-DD format.

### File links in Obsidian and VS Code

The default absolute file URL works independently of the note’s location if the editor allows local links. Editors can restrict which URL schemes they open, including `file:` and `message:`.

For relative links, set **Base for Relative Paths** to the folder containing the Markdown document, then use `[{filename}]({relativeUrl})`. For example, a note in the root of a vault can link to `[Project Plan.pdf](Docs/Project%20Plan.pdf)`. If you move the note into a subfolder, the editor resolves the same link from that subfolder.

The base defaults to your home directory. Use `{relativePath}` and `{absolutePath}` for display text. Use `{relativeUrl}` for an encoded relative destination. **Copy Link** always uses a file URL for a local file.

## Privacy and limitations

Linking runs only when invoked. It keeps no link history or database and makes no network requests. Raycast stores your preferences. Copied links can contain local paths, message identifiers, or excerpts of selected text. Mac photo links include the local item ID, filename, and capture time when available. Linking never exports the image or creates an iCloud sharing link. Review links before sharing. A link does not grant access to the underlying item.

Calendar and some link commands need the target app’s Copy action. Linking temporarily keeps the previous clipboard formats in memory and restores them after reading a fresh result. Clipboard history tools can observe this intermediate copy, including event details. Linking skips this step if the previous clipboard is marked concealed or transient. The final copy replaces the clipboard as usual.

Raycast supplies the text selection from the frontmost browser. Select text in the page itself, since selections in a search field or address bar may not identify page content. If no selection is available, Linking copies the page link.

## Development

From `extensions/linking`, run `npm ci` and then `npm run dev` to load the extension into Raycast. Once Raycast has generated the TypeScript definitions, run `npm test` for the automated app and formatting tests, `npm run check` for type checking, and `npm run lint` for Raycast’s validation.

## Roadmap

A future opt-in feature could use [macOS bookmarks](https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/AccessingFilesandDirectories/AccessingFilesandDirectories.html) to locate moved files. We will evaluate [Raycast’s encrypted LocalStorage](https://developers.raycast.com/api-reference/storage) for bookmark data and investigate how to reopen a file without maintaining a separate database. Native file URLs will remain the default.
