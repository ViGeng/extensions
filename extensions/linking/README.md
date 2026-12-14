# Linking

Linking copies a link to the current item on macOS. Open a PDF in Preview, select a message in Apple Mail, or highlight a passage in a browser, then run the same Raycast command. The default templates produce Markdown for notes in Obsidian and VS Code.

## Copy a link

| Command            | What it does                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| Copy Link          | It copies the native URL, including a text fragment when you select a passage on a webpage.     |
| Copy Markdown Link | It applies the template for the current item and copies plain Markdown.                         |
| Copy Link as…      | It previews the exact output before copying. A web selection also offers the original page URL. |

Assign hotkeys to the first two commands in Raycast Settings to copy without opening a picker. The first request for an app may prompt you to grant Raycast access in **System Settings > Privacy & Security > Automation**.

## What gets linked

- **Finder** uses a `file://` URL for each selected file or folder. When nothing is selected, Linking uses the current Finder folder. Moving or renaming a file can break its link.
- **Preview** uses the document in the front window, even when macOS omits the window’s document URL. The link opens the PDF or image without specifying a page or annotation.
- **Microsoft Word, Excel, and PowerPoint** prefer the local file for the active document, workbook, or presentation. Local links use the File template. If Linking cannot identify a single local file, it keeps the HTTPS address supplied by Office and uses the Webpage template.
- **TextEdit, Pages, Numbers, Keynote, and QuickTime Player** use the same file template as Preview. Linking reads the active window’s document URL through macOS Accessibility. If prompted, allow Raycast in **System Settings > Privacy & Security > Accessibility**. A window must expose a saved local file.
- **Apple Mail** uses each selected message’s Message-ID to create a `message://` link. It opens the whole message, even when you highlight part of its body. The message must still be available in Mail.
- **Safari, Chrome, Edge, Brave, and Arc** use the active HTTP or HTTPS tab in the front window. Select page text to link to a [text fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Text_fragments). Linking builds the fragment locally from the selected text. Long or multiline selections use the beginning and end of the passage. Repeated or edited text can prevent an exact match.
- **Other apps** show an unsupported-app notice. Linking leaves the clipboard unchanged when it cannot identify a target.

Multiple selections produce one URL per line or a Markdown bullet list. Linking prepares the entire selection before copying it.

Preview and Microsoft Office may ask you to let Raycast control the app. If the app supplies no path, Linking checks the active window through Accessibility. Save new documents before copying a link.

### Synced Office files

When Office returns a web address, Linking first checks the active window for a local file with the same name. For SharePoint, it also checks standard OneDrive folders under `~/Library/CloudStorage`. It matches the site and library names and the file’s path inside the library. For a personal OneDrive for Business library, it matches the organization and the path under Documents.

If your library uses a different name or a Finder shortcut, you can map one folder in **Raycast Settings > Extensions > Linking**. This mapping takes priority over automatic folder matching.

1. Set **Office Web Folder** to the direct folder URL, such as `https://example.sharepoint.com/sites/Research/Shared%20Documents`. Omit query parameters and sharing links.
2. Set **Office Local Folder** to the matching folder in Finder. Linking checks the same subpath beneath that folder the next time you copy a link.

Linking checks file metadata locally. It does not read document contents, create sharing links, or change permissions.

## Customize Markdown

Open **Raycast Settings > Extensions > Linking**. Each template has a working default. Type `\n` for a line break. Every template accepts `{title}`, `{url}`, and `{app}`.

| Template      | Default                                                   | Additional fields                                                 |
| ------------- | --------------------------------------------------------- | ----------------------------------------------------------------- |
| File          | `[{filename}]({url})`                                     | `{filename}`, `{absolutePath}`, `{relativePath}`, `{relativeUrl}` |
| Folder        | `[{filename}]({url})`                                     | `{filename}`, `{absolutePath}`, `{relativePath}`, `{relativeUrl}` |
| Apple Mail    | `[{subject}]({url})`                                      | `{subject}`, `{sender}`, `{date}`                                 |
| Webpage       | `[{title}]({url})`                                        | `{domain}`, `{source}`                                            |
| Web Selection | `> {selection} -- [Quoted from {source}]({highlightUrl})` | `{selection}`, `{highlightUrl}`, `{domain}`, `{source}`           |

### Web quotations

The default template puts a clickable source at the end of the quote. For example, a selection from a GitHub repository produces Markdown like this.

```markdown
> This is a sample passage. -- [Quoted from owner/repo](https://github.com/owner/repo#:~:text=This%20is%20a%20sample%20passage.)
```

The `{source}` field uses `owner/repo` for GitHub repositories and the page title elsewhere. If the title is empty or longer than 80 characters, it uses the hostname. Use `{title}` to keep a long title or `{domain}` for a shorter citation.

Browsers can skip a highlight when a selection ends halfway through a word. For longer selections, Linking includes a second, overlapping match using words inside the selection. The quoted text stays unchanged. For short passages, select whole words for the most reliable match. Copy the passage again to update an existing link.

To make the selected words themselves clickable, set **Web Selection Template** to `[{selection}]({highlightUrl})`. Use `{url}` instead of `{highlightUrl}` to cite the original page. A line starting with `> {selection}` keeps each line of a passage inside the quote.

### Email references

For a dated email reference, try `[{subject}]({url}) · {sender} · {date}`. The date uses the message’s local sent date in YYYY-MM-DD format.

### File links in Obsidian and VS Code

The default absolute file URL works independently of the note’s location if the editor allows local links. Editors can restrict which URL schemes they open, including `file:` and `message:`.

For relative links, set **Base for Relative Paths** to the folder containing the Markdown document, then use `[{filename}]({relativeUrl})`. For example, a note in the root of a vault can link to `[Project Plan.pdf](Docs/Project%20Plan.pdf)`. If you move the note into a subfolder, the editor resolves the same link from that subfolder.

The base defaults to your home directory. Use `{relativePath}` and `{absolutePath}` for display text. Use `{relativeUrl}` for an encoded relative destination. **Copy Link** always uses native URLs.

## Privacy and limitations

Linking runs only when invoked. It keeps no link history or database and makes no network requests. Raycast stores your preferences. Copied links can contain local paths, message identifiers, or excerpts of selected text. Review them before sharing. A link does not grant access to the underlying item.

Raycast supplies the text selection from the frontmost browser. Select text in the page itself, since selections in a search field or address bar may not identify page content. If no selection is available, Linking copies the page link.

## Roadmap

A future opt-in feature could use [macOS bookmarks](https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/AccessingFilesandDirectories/AccessingFilesandDirectories.html) to locate moved files. We will evaluate [Raycast’s encrypted LocalStorage](https://developers.raycast.com/api-reference/storage) for bookmark data and investigate how to reopen a file without maintaining a separate database. Native file URLs will remain the default.
