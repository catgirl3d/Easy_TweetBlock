# Easy TweetBlock Changelog

Release history and notable changes for Easy TweetBlock.
Sections are ordered by version, newest first.

## v0.3.4 (unreleased)

### Fixed
#### Block button
- Block buttons work on both layouts X currently serves: they appear again on posts, profiles, and in follower, following, and search user lists even when X shows its previous layout, line up with X's own controls in profiles, and one-click blocking works through the post menu on that layout too.
- The add-to-list and block buttons in user lists stay in one row again when X shows its previous layout.

#### Ad filtering
- Promoted posts are detected again when X shows its previous layout, so Hide and Hide + block work there too.

## v0.3.3 - 2026-12-20

### Changed
#### Store listing
- The store summary now mentions that you can batch-block from followers and following, not just from local username lists.

### Fixed
#### Block button
- The block button is back on the redesigned X: it appears on posts in the feed, on profile pages, and in follower, following, and search user lists, and one-click blocking works through X's updated menu and confirmation dialog.
- The add-to-list and block buttons in user lists no longer leave an empty gap or squeeze the account details when X shows a hidden label next to the follow button.

#### Ad filtering
- Promoted posts are detected again on the redesigned X, so Hide and Hide + block work as before.

#### Followers tool
- Followers and following scans work again on the redesigned X. X changed how follower lists are requested, so starting a scan failed with a 404 error; the Followers tool now uses the new requests and keeps paging through the list.

## v0.3.2 - 2026-12-11

### Changed
#### Store listing
- The extension is now listed as Easy TweetBlock — One-Click Twitter/X Blocker. The store summary now mentions X (Twitter), one-click blocking, promoted posts and ads, and batch blocking, making the extension easier to find in add-on search.

## v0.3.1 - 2026-12-11

### Changed
#### Ad filtering
- Hide + block no longer blocks @grok. Grok's promoted posts are still hidden, but the account itself stays unblocked, so Grok's replies keep showing up on X. If an earlier version already blocked @grok, unblock it on X; its entry stays in the ad block history.

#### Popup
- The "Report an Issue" link in the popup footer now opens the new support site at feedback.lisova-minds.de.

### Fixed
#### Block button
- The block button no longer lands in the wrong place in the post header on posts that also show a Subscribe button, with or without the Grok button next to it.

## v0.3.0 - 2026-10-09

Adds an ad block history view, plus fixes for buttons injected into X.

### Key Changes

- Added an ad block history: successful auto-blocks from Hide + block mode are saved locally, and a new link with a counter in Settings → Ad filtering opens a newest-first list with profile links and dates. Re-blocking an account updates its entry; unblocking it on X does not remove it. The list refreshes while the popup is open.
- Fixed the block button falling out of the tweet header action bar on tweets that have body buttons (such as "Show more") or footer actions.
- Fixed the block button placement on non-English X interfaces by detecting the Grok button through its label text.
- Fixed the action buttons in user rows stacking vertically in Chrome after X re-rendered a row; they now stay in one horizontal row.
- Updated the extension description used in stores to reflect promoted post filtering and username list management.
- Simplified the Settings description.

## v0.2.1 - 2026-10-09

Trust and permission fixes for the Firefox install and update flow.

### Key Changes

- The extension now declares that it does not collect or transmit any data. The Firefox install page used to claim it collects authentication information, website activity, and website content, even though everything stays on your device.
- Removed the unused abs.twimg.com permission, so Firefox now asks for access to two sites instead of three.
- Added a warning with an "Enable access" button in the popup: if access to X/Twitter is disabled (for example, after an update added a new host, or you revoked it yourself), you can restore it in one click.

## v0.2.0 - 2026-10-09

Feature update with promoted post filtering, a refreshed popup, and dark theme fixes.

### Key Changes

- Added promoted post filtering with Off, Hide, and Hide + block modes. Hide is the default; Hide + block also blocks the author of each detected promoted post. Switch to Off in Settings if you want promoted posts back.
- Fixed the white background Firefox showed around the popup panel; the panel and native controls now stay dark.
- Fixed the outline block buttons on X's dark theme: the icon no longer blends into the background, and the border no longer clashes with native controls.
- Refreshed the popup with card icons, settings grouped into sections (Ad filtering, Block button, Add button, Batch blocking), an unsaved-changes bar, and smoother view transitions.
- Reworked the Followers tool: one scan now fills a queue of ready accounts up to "Find up to" instead of stopping at one batch, so several block runs can reuse it. A safety limit pauses long scans and offers to resume.
- The follower scan is now tied to the profile and source instead of the limits, so changing "Block up to" or "Find up to" no longer resets the preview; Reset scan appears only while a scan exists.
- Added a warning when a follower block run starts, reminding to keep the popup open until blocking completes.
- Renamed the follow graph heading to Followers Tool.

## v0.1.0 - 2026-07-18

Initial release of Easy TweetBlock.

### Key Changes

- Added Chrome and Firefox Manifest V3 builds.
- Added username blocklists, follower scanning, and native X block flows.
- Added deterministic ZIP and XPI production packages.
