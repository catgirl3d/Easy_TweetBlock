# Guidelines for AI Agents

## Changelog Discipline
- **Always update `changelog.md`** when adding or materially changing a user-facing feature, or when fixing a bug that users could notice.
- New entries go into the newest `## vX.Y.Z (unreleased)` section at the top of the file. If there is none, create one for the next version. Sections are per version, newest first.
- Inside a version section, group entries under `### Added`, `### Changed` and `### Fixed` (only the groups that have entries, in that order), and within each group by area with `####` headings, such as Ad filtering, Block button, Add button, Popup, Followers tool, Username lists or Site access.
- Entries are release notes: the user-visible delta of the upcoming release. Say what the user now sees or can do, and why it matters when that is not obvious, in plain words: no function names, selectors, file paths or test counts. Typical forms: "X is now available…", "X now…", "X no longer … when …".
- While a feature is still unreleased (not part of a tagged release), do not add entries for its internal iterations or pre-release fixes; adjust the feature's own bullet to its final behavior instead. Once a feature has shipped in a release, later fixes to it get their own entries.
- Do not add internal refactors, formatting-only changes, test-only changes, or CI and tooling changes.
- Before finishing the work, compare the final changes with `changelog.md` and make sure no user-facing change is missing.

### Release freeze
- At release, rename `## vX.Y.Z (unreleased)` to `## vX.Y.Z - YYYY-MM-DD`, in the same change as the `manifests/base.json` version bump.
- Use a plain ASCII hyphen ` - ` between the version and the date, never an em dash `—`. `scripts/extract-release-notes.js` finds the section for the GitHub release body by this exact heading form; an em dash, or a heading still marked `(unreleased)`, makes the release job fail with "Could not find changelog section".
- Keep the file name lowercase `changelog.md`: the release script reads that path, and CI runs on a case-sensitive file system.
- Sections released before v0.3.1 use the older flat `### Key Changes` format. Leave them as they are: their text is already published in the GitHub releases.
