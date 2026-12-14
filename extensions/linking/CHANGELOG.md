# Linking Changelog

## [Initial Release] - 2026-12-14

The first demo brings native links and customizable Markdown to Finder, Apple Mail, and web browsers. It includes a format preview, text fragments for web selections, and a configurable base folder for relative paths. Tracking moved files remains on the roadmap.

## [Demo update] - 2026-12-14 14:36 UTC

This update makes sources easier to follow from notes. Web quotations now end with a clickable source inside the quote. Linking adds support for saved documents in Preview and five other macOS apps. The link icon now uses opposite black and white palettes for light and dark appearances.

## [Demo update] - 2026-12-14 15:06 UTC

This update addresses missing document URLs in Preview. Linking now asks Preview and Microsoft Office for the active file before checking window metadata. The default web quotation separates the source link from the passage with two hyphens.

## [Demo update] - 2026-12-14 15:34 UTC

This update targets missed highlights and Office links that open in a browser despite a local sync. Longer web quotations now include an overlapping text match to handle partial words. Office links now prefer an active local file, a configured folder mapping, or a unique OneDrive match before falling back to HTTPS.

## [QuickTime, Mail selections, and Photos] - 2026-12-14 19:30 UTC

The plan was to resolve saved QuickTime files, retain selected Mail text in notes, and link to Photos items across devices without sharing images.

QuickTime now supplies the front document’s file before Linking checks window metadata. The default Mail template uses selected text or the message subject. Mac photo links open through Raycast and try a unique filename and capture-time match if the local ID changes. Copy Link as… also offers a filename search for iPad.

A live QuickTime file check and a Photos lookup passed on macOS, including a simulated change of photo ID. The six automated tests cover the three apps. A second Mac and iPad were unavailable for device testing.

## [Music, app links, projects, and chats] - 2026-12-14 19:55 UTC

The plan was to extend the existing copy commands to eight more app workflows, prefer direct links, and clearly label search results.

Linking now handles Apple Music, NetEase Music, the Mac App Store, Calendar, Notes, TickTick, Visual Studio Code, and ChatGPT or Codex. Open App Link resolves local notes, event UIDs, and Music library IDs. Copy Codex Chat Link lets you choose a local thread when the app hides its URL. The shared Accessibility reader now handles macOS returning the application count as text.

The App Store returned a direct link in a live check. The saved ChatGPT window did not return a usable link, so use the Codex picker for indexed local chats or the browser for web chats. The remaining integrations have automated coverage and still need live verification.
