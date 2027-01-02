# Kira · Solo

A single-owner reporting workspace for a single pentester or bounty researcher. This branch is an early rewrite for personal evaluation. The previous app remains on `main`. A local installation uses SQLite. A Vercel deployment uses a dedicated Supabase project. Each starts empty, with no import from the old app.

## Personal cloud deployment

Follow the [Vercel and Supabase guide](docs/site/operations/vercel.mdx) before deploying. The production sign-in page requires the approved owner, a single-use activation code and email confirmation for registration. Apply the [dedicated project migration](supabase/migrations/20270101000000_solo.sql) only to a new Supabase project. It closes registration to other users. Never upload the local database or private credentials.

For existing Supabase deployments apply the [session assurance migration](supabase/migrations/20270102000000_session_assurance.sql) before enabling [two-factor authentication](https://docs.kira.andrewvirya.me/operations/security#enable-an-authenticator). Verify access to the project dashboard first.

The host instructions and SQLite utilities below apply to the local deployment. See the [deployment record](docs/PHASES.md#fase-13--deployment-pribadi) for cloud verification and open checks.

## Optional Grafana monitoring

Use [Settings → Monitoring](docs/site/operations/grafana.mdx) to check the probe and download the [dashboard](public/monitoring/kira.json), [Prometheus config](public/monitoring/prometheus.yml) and [rules](public/monitoring/kira.rules.yml). The endpoint `/api/metrics` is off by default. Set a separate random `KIRA_METRICS_TOKEN` on the server and provide it to Prometheus as a bearer credentials file. Use TLS beyond loopback. An optional `KIRA_GRAFANA_URL` adds a dashboard link.

Local mode checks SQLite owner presence, disk headroom and an optional `KIRA_BACKUP_MARKER` file. Cloud mode checks Supabase Auth availability only. Scrapes do not use owner cookies, read report contents or forward business data to Grafana.

## Documentation

Open [Kira documentation](https://docs.kira.andrewvirya.me/) or choose **Documentation** on the sign-in page or in the account menu. The app’s `/docs` route opens the public guide. The [Mintlify source](docs/site/index.mdx) has separate paths for [report authors](docs/site/guides/first-report.mdx) and [operators](docs/site/operations/install.mdx). Review [tested environments](docs/site/operations/validation.mdx) before trying the private VM or Kubernetes examples.

To preview the docs separately from the application, use Node 24 and pnpm 11.25.0. Run each command from the directory containing [docs.json](docs/site/docs.json). The first run downloads the CLI and preview assets.

```sh
cd docs/site
pnpm dlx mint@4.3.206 validate
pnpm dlx mint@4.3.206 broken-links
pnpm dlx mint@4.3.206 dev --no-open --port 3312
```

Open [the local documentation](http://localhost:3312). Use **Find a topic** or browse the single sidebar from **Installation** through **Report writing**, **Monitoring** and **Reference**. Mintlify’s global search requires CLI login in local preview. Add new pages to the navigation and [topic finder](docs/site/snippets/topic-finder.jsx) and keep all screenshots synthetic. Only `docs/site` is the Mintlify root. The planning files in `docs/` and the [local monitoring probe](docs/examples/monitor.py) live outside it.

## Run locally

Use Node.js 24.15 or later in the 24.x line and pnpm 11.25.0. Package installation needs internet access. The installed application uses local fonts, server storage and renderers.

```sh
git clone --branch rewrite/solo https://github.com/dedgh0st/kira.git
cd kira
corepack enable
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Open [the local workspace](http://127.0.0.1:3000) on the host. The first visitor creates the owner account. Complete setup on a trusted machine and keep the password in a password manager. Sessions expire after 12 hours. There is no email recovery service.

For development use `pnpm dev`. For Docker use `docker compose up --build -d`. Compose publishes only on loopback and stores the database in the `reports` volume mounted at `/data`. Native runs store data in `data/kira.sqlite` or a private directory specified by `KIRA_DATA`. Run one instance per data directory. Never point it at a public directory. Keep the installation local. Remote access would need a separate security review and HTTPS.

## Organize the workspace

- **Dashboard** shows active engagements, recent reports and the severity mix of Open and Retest findings. Archived reports are excluded. Click a metric to open the corresponding list.
- **Clients**, **Projects** and **Engagements** are optional. Create a project inside a client and an engagement inside either one, or start standalone. Add multiple reports from the same engagement. Parent pages include reports from their descendants. Move a report using **Overview → File under**. Move linked items and restore and move any archived reports before deleting their parent.
- A new report suggests its client's name. The name in an existing report is independent of its workspace location. Internal notes and engagement assets are searchable locally and stay out of exports. Copy only the intended scope into the report.
- **Findings** filters by severity and tracking status. Changing the status creates a report revision. The status appears in new exports. Open, Retest, Fixed and Accepted Risk are manual decisions separate from individual retest results. Review older findings after upgrading. They start as Open.
- **Quick search** opens with Cmd+K or Ctrl+K. Use the arrow keys and Enter to open an active report, finding or directory item, or jump to a workspace page. Search runs in the browser. The editor saves pending changes before opening search.
- **Library** manages reusable finding text. **Report templates** manages designs, section outlines and defaults for new reports. **Settings** manages the profile, branding defaults, sessions, encrypted backups and image retention.

## Report templates

1. Open **Report templates** from the workspace. Preview any design using a sample cover and outline. The built-in Pentest, Bug bounty and Retest designs follow the current workspace branding. Retest uses the Pentest report type with verification sections.
2. Select **New template** or duplicate an existing design. Choose a unique name, then adjust the cover, colors, page details, document control and sections. Add optional plain starter text to individual sections. For Bug bounty, choose a submission format. Review your changes and select **Save template**.
3. Use **Set default** separately for Pentest and Bug bounty. **New report** preselects that type's default. You can change the selection or click **Use** on a template card. Reports receive independent copies. Later changes to templates and settings leave existing drafts and final versions untouched.
4. Edit or delete custom designs from their cards. Built-ins are read-only. Deleting a default restores its type's original built-in. An edit based on an outdated version is rejected. Copy changes before refreshing.

**Export JSON** downloads a portable, unencrypted version 1 template. It includes branding, page settings, section order, hidden sections and all starter text. Review those fields before sharing. Use generic wording and keep sensitive details out of templates. Report titles, client records, authors, findings, logos, images and signatures are outside the template format. Add logos and engagement-specific content in each report.

**Import JSON** accepts a Kira report template up to 1 MiB. Review the contents before saving a new copy. Imports never overwrite existing templates or change defaults. Kira validates the format, version, field limits and required sections. Templates support up to 40 sections and 4,000 characters of starter text per section. Use plain text without HTML tags or embedded images. Templates are included in workspace backups.

### Visual builder and variables

On desktop, **Live preview** updates as you edit a template. Use **Preview** for a larger view or on small screens. The sample uses Orbit Labs and two example findings. Preview the actual report before sharing it.

- Choose a cover, optional title override, subtitle, accent, typeface, body size (9–14 pt), and A4 margins (16–35 mm per side). PDF embeds the selected font. Word requests the matching typeface from the reader's system. Install the bundled [Liberation fonts](public/fonts/LICENSE.txt) locally for a closer match. Font files are served locally. The default uses Roboto for PDF and Arial for Word.
- Drag a section by its grip or use the arrow controls. Hide optional sections or select **Start on a new page**. In PDF and Word, the linked contents list follows the visible, nonempty sections. Word calculates page references when fields refresh. Refresh fields in Word after changing pagination. Browser previews show break markers. Actual page boundaries depend on the document renderer.
- Set the header, footer, watermark and optional confidentiality notice under **Report design** or in the template. The notice follows the cover in PDF and Word. Markdown omits print settings.
- Use **Insert variable** to place a token at the cursor, or type it directly in a section. Leave each token in one formatting run. Placeholders remain editable in drafts. Values resolve once when previewing or exporting. Unknown placeholders block finalization. The report date is the UTC export date. Previously issued files keep their original content.

| Variable | Value |
| --- | --- |
| `{{client.name}}` | Client or program |
| `{{report.title}}`, `{{report.date}}` | Title and ISO date |
| `{{author.name}}` | Author, omitted from bounty submission text |
| `{{findings.total}}` | All findings, including fixed ones |
| `{{findings.critical}}`, `{{findings.high}}`, `{{findings.medium}}`, `{{findings.low}}`, `{{findings.info}}`, `{{findings.none}}`, `{{findings.unrated}}` | Count by effective severity, with valid CVSS scores taking precedence |

In **Related findings**, select another finding in the same report. References point to the same finding after reordering. Removing the target clears its incoming references. Browser previews, PDF and Word link to the target. Markdown uses its current label and title. Figure numbers follow finding and image order.

## First report

1. Create an example with synthetic data, or choose **New report** and select Pentest or Bug bounty.
2. Use Overview for client details, scope, period, methodology and report branding. Add findings or insert an independent copy from the finding library. Enter a manual severity or a complete CVSS 3.1 or 4.0 base vector.
3. In a finding, paste, drop or select a screenshot. Mark it up, then use **Redact** for sensitive areas. Inspect the entire image at actual size before selecting **Preview** and **Apply**. Give the image a caption and confirm the privacy check.
4. Use **Report design** for covers, logos, colors, a linked contents page and section order. Write custom sections in **Overview**. Hiding a section omits it from new exports while keeping its text in the draft. Required sections stay visible.
5. Format report sections, findings and templates with the toolbar. External text pastes as plain text. Apply formatting inside Kira. Markdown retains structured text and tables. Cover styling and logos apply to PDF and DOCX.
6. Wait for **Saved** before leaving. On a revision conflict, copy your edits before reloading. Review the generated files under **Review & export**. Plain text fields preserve line breaks. The Markdown export uses relative image links inside a ZIP. Check the destination program's formatting and upload the attachments manually.
7. A final version stores its PDF, DOCX and ZIP together. Subsequent saves create a working revision. Version numbers follow draft saves and can skip numbers. Final versions remain available in the editor. Archive hides a report from active lists.

## Review and retests

1. Open **Review & export**. Select an issue to focus the relevant field, image control or design setting. Resolve the required items and inspect warnings before confirming the review. Sensitive-text checks use simple patterns and can miss secrets. Inspect the exported files and images yourself.
2. Once you have a final version, choose **Compare versions**. Pick a final version as the **Baseline** and compare it with the current report or a newer final. Open **Report & design** for document changes. Filter the findings by change type or choose **Retested** to see changes to retest entries. Kira matches findings by their internal IDs, even after renaming or reordering. The comparison shows stored fields, including template variables before substitution. Use the exported files to check pagination and rendered values.
3. To record a result, open **Compare & retest** in a finding. Choose the baseline, compare it with the current report and select **Retest against v…**. The finding must exist on both sides. Set the result and notes, then wait for **Saved**. **Against v…** reopens the comparison. **Add retest** creates an entry without a baseline. Neither action changes the tracking status. Bounty submission text omits retests.

Only the signed-in owner can retrieve final snapshots. Kira checks the report, version and finding ID when saving a linked retest. The optional baseline is part of the existing report JSON and requires no database migration. Older builds can drop the link when saving the draft. [Back up the workspace](#backup-and-restore) before rolling back.

## Finding library

Open **Library → Finding library** from the workspace or **Finding library** in the report editor. To try it with synthetic data, save [example-findings.json](docs/example-findings.json) and choose **Import**.

- **New template** saves a title, optional category (up to 64 characters), description, impact, remediation and references. Pick an existing category or type a new one. Older templates appear under **Uncategorized** without a database migration.
- Search matches all the words you enter across titles, categories and the four text fields. Combine it with the category filter. Expand a row to read the text and link destinations.
- **Insert** in the report editor creates an independent finding with a fresh ID. Enter assets, severity and evidence in the report. Category stays in the library. Editing or deleting the template leaves existing reports unchanged.
- **Export** starts with the filtered results. Select up to 100 templates, check their contents and choose **Download JSON**. The file is unencrypted. Review all text and links for names, private URLs, tokens and other client information before sharing. Kira cannot identify every secret typed into free text.
- **Import** previews the file locally. Only selected entries are submitted after confirmation. Changing the selection resets the confirmation. The server checks the file again and saves new entries in one transaction. A matching title in the same category is skipped, ignoring case and extra spaces. Duplicate pairs inside one file must be resolved before import.

The portable format is UTF-8 JSON with `format` set to `kira.finding-library`, `version` set to `1` and a `templates` array of 1–100 entries. Each file is limited to 2 MiB. Use the example for plain text. Kira also preserves supported rich text and HTTP(S) links. Local IDs, tracking history, report fields, asset lists and evidence are excluded. Image nodes, data image URLs and common image markup are rejected. Keep a [workspace backup](#backup-and-restore) for a full restore.

## Finding intelligence

- **Generate ID** creates a report-local ID in the form `KIRA-YYYY-001`. You can edit it. Custom IDs stay with findings when reordered. If left blank, positional labels (F1, F2, …) follow the current order. Finalization checks for duplicates without exposing internal UUIDs.
- **Add asset** adds a separate endpoint. Existing line-separated asset lists still work. Exported asset lists omit blank lines and exact duplicates.
- **Calculator** supports the base metrics of CVSS 3.1 and 4.0. Choose every metric or paste a complete base vector. A valid vector drives the severity shown in reports, dashboards and exports. Clear the vector to use the manual rating again.
- Search CWE by number or name. The bundled catalog contains 957 non-deprecated weakness entries from [MITRE CWE 5.1](https://cwe.mitre.org/data/downloads.html). Kira suggests a category when the [OWASP Top 10 2025](https://owasp.org/Top10/2025/) lists exactly one match. Confirm or override it for the individual finding. You can also select OWASP without a CWE. No lookup sends report data off the server. The frozen snapshot and its third-party notices are in `lib/catalog.json` and the finding editor.
- **Likelihood** and **Business impact** are optional manual judgments. Each cell in the 3 × 3 risk matrix counts findings with that pair of ratings. Missing assessments are excluded and counted separately. The severity distribution includes all findings, including fixed ones.

## Report presentation and submissions

**Report design** provides Corporate, Midnight and Minimal visual templates. Select a template before customizing the accent and cover layout. PDF and Word support page headers, footers, page numbers, a watermark, a severity chart, a risk matrix and a summary table. Inspect the downloaded documents for pagination. Word uses an editable native chart and a shaded title panel. PDF uses a full-page design. Headers, footers and page numbers start after a dedicated cover.

New pentests include analytics and document control by default. Turn them on for older drafts in **Report design**. Enter a document ID, reviewer and publication note. Document control includes the version, UTC date, author and published revision notes from prior finals for this report. Dates unavailable on older finals appear as a dash. Review these names and notes before sharing. Previous downloads are unchanged.

In **Bug bounty**, select Responsible disclosure, HackerOne, Bugcrowd or Intigriti when creating a report or in **Submission preview**. Inspect the draft, switch to Markdown or use **Copy Markdown**. The ZIP uses the same text and includes the evidence files. Attach images and adapt the text to each program manually. These are local writing templates, with no platform login, automatic submission or guarantee of identical rendering. Bounty Markdown omits the report author, tracking status, retests and business priority. PDF and Word remain full reports.

## Evidence Studio

Open a finding and select, drop or paste one or more PNG or JPEG images. Each finding can hold up to 40 images. The studio opens one image at a time. **Preview** shows the final frame. **Apply** uploads that frame and advances to the next image. **Skip** discards the current image. **Cancel** discards the remaining queue and leaves previously applied images in place.

- Draw shapes and arrows, write a label, add consecutive step numbers, highlight text or use the pen. Use **Select** to move an object, drag its lower-right handle to resize it or change its settings. Drag with **Crop** to keep a region. Undo restores the previous frame while the studio is open.
- Use **Spotlight** to dim the background or **Magnify** to enlarge a detail. Cover sensitive data with **Redact**. It paints an opaque mask before effects sample any pixels and again after rendering. Browsers without canvas filters use a local box blur on the masked pixels. Blur can look different across browsers.
- Tool shortcuts appear beside their names on desktop. Press V to select, D to redact, T for text or C to crop. Press + or − to zoom and 0 to fit. Click the zoom percentage for actual size. Use Cmd/Ctrl+Z to undo and Cmd/Ctrl+Shift+Z to redo. Delete removes the selection. Text input keeps its own shortcuts.
- Add a caption and review each saved image. Drag the grip or use the arrows to reorder figures. Numbers follow the new order. Open a thumbnail to view it full screen, use the arrow keys to change images and choose **Download PNG** to save an individual figure. Reopening an image for editing starts with the saved pixels and an empty undo history.

## Data handling

- Editing runs in browser memory. Cancel discards local edits. Apply uploads a flattened PNG. Pixelation and blur may leave information readable. A solid mask overwrites selected pixels in the rendered image. It cannot hide anything outside the selection. The source file and system clipboard remain under your control.
- Images accept PNG and JPEG up to 24 MiB and 16 megapixels. Uploaded renders are limited to 32 MiB. Keep individual assessments small while testing. Rendering runs in memory.
- Removing or replacing an image in a draft does not guarantee erasure of previously uploaded copies, final reports, downloads or backups. If a secret was ever visible in a saved image, revoke it and review every retained copy.
- Protect the host, storage volume, clipboard and exports. The database and downloaded reports are plaintext. Use encrypted storage and a secure delivery channel. Quality checks do not detect every secret. Use synthetic evidence until you have validated the workflow for your environment.

## Sessions and owner recovery

Open **Settings → Security** to review session expiry times, sign out other sessions or change the owner password. Save edits first. A password change requires the current password and ends every session. Already downloaded data and content displayed in other tabs can remain visible.

If you forget the password, stop the service, make a protected backup and use the host console. The reset command needs write access to the data directory and signs out every session. In Bash, with shell tracing off, run the following from the app directory. Use a unique password of 12–256 characters.

```bash
set +x
read -rs -p 'New owner password: ' next_password
printf '\n'
printf '%s' "$next_password" | node scripts/reset-password.mjs
unset next_password
```

For Compose, replace the command after the pipe with `docker compose run --rm -T kira node scripts/reset-password.mjs`. Restart the original service after the reset. There is no remote reset endpoint. Access to the host or volume grants control of the workspace.

## Image retention

**Settings → Storage & backup** shows sizes for images and final exports. Unused images include replaced logos, removed evidence and completed uploads that were never attached. Counts are logical sizes. SQLite may reuse freed pages without shrinking its file.

- Automatic cleanup starts **off**. Select 7, 30 or 90 days, review the change and confirm with the owner password. The first signed-in workspace load at least 24 hours after the policy change or previous run triggers the next check. An idle installation does no background work.
- **Review cleanup** lets you manually delete unused images after 24 hours, even when automatic cleanup is off. Confirm the count and size before entering the owner password. A changed selection requires a fresh review. Linking an image protects it immediately. Removal or another upload of the same image restarts its grace period.
- Kira checks every saved draft, archived report, logo and final snapshot in a transaction before deleting anything. Cleanup never deletes reports or final files. Disconnecting an image in a draft leaves earlier finals intact. An unreadable report or a missing reference stops cleanup.
- Take a backup before changing policy. Deletion is permanent in the active workspace. Copies in backups and exported files have their own lifetimes. Keep encrypted backups on a separate volume, verify regularly and dispose of copies under the engagement's retention policy.

## Backup and restore

Before upgrading, make and verify an encrypted backup with the previous release. The first connection upgrades schema versions 1 through 3 to version 4 in a transaction. It keeps existing reports, templates, pictures and final files. Version 4 adds an image timer table and a retention policy. All existing images get a fresh grace period on migration. Restore supports versions 1 through 4. For rollback, stop the service and restore the pre-upgrade copy into a new directory using the previous release. Keep the upgraded volume separate.

### Download from Settings

1. Open **Settings → Storage & backup → Create encrypted backup** on the trusted local host. Enter the owner password and a separate high-entropy passphrase of 12–256 characters. Store it in a password manager. Kira cannot recover it.
2. The server stages a consistent private SQLite snapshot, checks the copy, removes sessions and encrypts it with [age](https://age-encryption.org/) before download. The backup includes the owner password hash, templates, retention policy, reports and all stored images, including unused images. The browser buffers the encrypted file. For large workspaces use the streaming CLI below.
3. Install the age CLI on the recovery host. Use a private, encrypted filesystem with space for the temporary plaintext and restored database. Run these commands from Kira's directory in Bash. Change the file path and use a fresh recovery directory.

```bash
set -eo pipefail
umask 077
staging=$(mktemp -d "$HOME/.kira-restore.XXXXXXXX")
age -d -o "$staging/copy.sqlite" "$HOME/Downloads/backup.sqlite.age"
node scripts/storage.mjs verify < "$staging/copy.sqlite"
KIRA_DATA="$HOME/kira-restored" node scripts/storage.mjs restore < "$staging/copy.sqlite"
rm -- "$staging/copy.sqlite"
rmdir -- "$staging"
```

Check the exit status of decryption before using any output. If interrupted, remove leftover plaintext from the private staging directory. Compare the counts and combined SHA-256 digest of images and final files printed by verify and restore. Verification checks database integrity, foreign keys, picture references, image digests and basic final file signatures. Open the restored reports and compare sample downloads with trusted originals. Restored sessions are empty. Sign in with the owner password from the backup. A restored automatic policy waits at least 24 hours before the next cleanup.

### Command-line backups

The storage utility creates a consistent SQLite snapshot and removes active sessions from the snapshot. It streams plaintext through the pipe. Use GnuPG on the host and protect its passphrase separately. Keep backups outside the repository. Temporary staging files are created under the data directory.

```bash
set -eo pipefail
umask 077
node scripts/storage.mjs backup | gpg --symmetric --output "$HOME/kira-backup.gpg"
gpg --decrypt "$HOME/kira-backup.gpg" | KIRA_DATA="$HOME/kira-restored" node scripts/storage.mjs restore
KIRA_DATA="$HOME/kira-restored" pnpm start
```

Stop the original server before using the same port. Restore only a trusted backup into a new directory. The utility refuses to overwrite an existing database. For Docker, replace the backup command before the pipe with `docker compose exec -T kira node scripts/storage.mjs backup`. Restore into a fresh volume with `docker compose -p kira-recovery run --rm -T kira node scripts/storage.mjs restore` after the pipe. Build the recovery project's image first. Verify sign-in, counts and previous downloads before switching over. Keep the previous image and its original volume for rollback.

## Verification

See the [personal release checklist](docs/RELEASE.md) for the document readers, synthetic load measurements, dependency review and rollback procedure. The upgrade drill needs a full Git checkout.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm check:licenses
pnpm build
pnpm check:release --upgrade
pnpm exec playwright install --with-deps chromium webkit
pnpm test:e2e
KIRA_BROWSER=webkit pnpm test:e2e
pnpm audit --prod
```

Set `KIRA_CHROMIUM` to use an existing Chromium executable. Playwright creates a fresh temporary database and runs on loopback port 3276.

Set `KIRA_VISUAL=1` for either browser suite to check horizontal overflow and save screenshots under `test-results/`. The views use synthetic data at desktop, tablet, mobile and 640 × 450 CSS pixels (simulated 200% zoom reflow from 1280 × 900). CI enables these checks.

GitHub Actions runs the checks and a separate Compose smoke test on pushes and pull requests targeting `rewrite/solo` or `main`. The browser suites run sequentially with separate temporary databases. Chromium also verifies the system clipboard. WebKit checks the copy status or manual fallback and matches Markdown against the exported ZIP.

See [implementation phases](docs/PHASES.md), [requirements](docs/KIRA-PRD.md) and [milestones](docs/KIRA-BACKLOG.md). This branch has no new project license. The personal cloud installation is restricted to one owner.
