# Personal release checks

Run these checks before using a new Kira build with a private workspace. They use a synthetic owner, an ephemeral loopback port and temporary databases. The checks never need a real client report or owner credentials.

## Reproduce the checks

Use a full checkout of `rewrite/solo`, Node 24 and the pinned pnpm version. The document checks use LibreOffice Writer (`soffice`), Liberation fonts and Poppler (`pdfimages` and `pdftotext`). On Ubuntu 24.04 the packages are `libreoffice-writer`, `fonts-liberation2` and `poppler-utils`. These tools are only required on the test machine.

```sh
pnpm install --frozen-lockfile
pnpm check:licenses
pnpm audit --prod
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm check:release --upgrade --keep
```

- Use a regular production build for this check. The runner starts the Next.js request handler in the test process. A standalone container has a separate [smoke test](../.github/workflows/solo.yml).
- `--upgrade` runs an additional recovery drill. It needs Git, tar and commit `8f0b17dc0a33e8e61738afafd209574b9c524595` in local history. The script reads that revision's database code and storage CLI into a temporary folder and runs them with the installed Node dependencies.
- `--keep` retains synthetic PDF, DOCX, Markdown ZIP and Writer PDF samples in the printed temporary directory. Databases and application sessions are removed. Omit this flag in CI.
- Run the [browser checks](../README.md#verification) too. A failed check returns a nonzero status. Investigate the first failed assertion or external command before promoting the build.

## Document compatibility and load

The runner saves a draft, uploads flattened PNGs, finalizes it once and downloads all three artifacts through the authenticated API. It checks finding codes, severity, the end of a 100-row table, figure numbers, caption order, printed page numbers and image positions. Both the native PDF and the Writer rendering must keep each caption on the same page as its image. Layout engines can paginate differently.

The expected media come from the server after upload. The check compares decoded PDF image pixels and the exact PNG bytes in DOCX and Markdown ZIP. It resolves the relative paths in Markdown. Each report has an extra detached upload, including the empty report. Extra or missing media fail the check.

| Fixture | Findings | Linked PNGs | Total megapixels | PDF pages | Writer pages | Finalization | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Empty | 0 | 0 | 0 | 3 | 3 | 306 ms | 245 MiB |
| Standard | 5 | 10 | 28.96 | 16 | 15 | 404 ms | 378 MiB |
| Large | 50 | 40 | 72.16 | 97 | 56 | 812 ms | 496 MiB |

These are observations from one sequential Linux x64 run with two CPU cores, Node 24.22.3, pnpm 11.25.0, Next.js 16.5.3 and LibreOfficeDev 26.8.0.0.alpha0. Each nonempty case includes one 1,000 × 16,000 screenshot and 1,600 × 900 images. Flat graphics compress well. Large photos and simultaneous users can need more memory. The timer covers only finalization. RSS is the cumulative high-water mark of the Node process including the harness, excluding child applications. Use these measurements as a baseline when testing future builds.

For a release targeting Microsoft Word, open the samples in that version of Word. Refresh fields and inspect the contents, risk tables, page breaks, links and tall image at print zoom. Record the application version and any differences. The local run covered LibreOffice Writer through its headless conversion interface. Microsoft Word remains unverified.

## Upgrade and rollback

The rehearsal creates a schema 3 workspace with the historical store and a synthetic final containing the standard fixture's exported files. It encrypts the previous CLI's backup with age, verifies the decrypted copy, restores into a fresh directory and opens that copy with schema 4. It verifies owner sign-in, empty restored sessions, ten image timers, a new draft edit and identical hashes of images and final files. The previous CLI must reject the upgraded backup. It must still restore the original encrypted backup in a third directory. The recovered records must match the original. The drill checks storage compatibility using current dependencies. It does not install a historical web frontend.

### Upgrade a private workspace

1. Record the current commit or image digest and data path. Pause edits. Follow the [backup instructions](../README.md#backup-and-restore) and verify the encrypted backup. Store the passphrase separately.
2. Keep the previous image, application and volume intact. Restore into a new private directory or named volume. Start the candidate on loopback with only that copy. The first connection can migrate its schema.
3. Check sign-in, report and image counts, template categories, a previous final download and a new draft save. Compare the media and artifact digest before resuming edits.
4. If a check fails, stop the candidate. Restart the previous build against the untouched previous volume or restore its pre-upgrade backup with the matching CLI into a fresh location. Check the same counts and files before resuming work. Keep any post-upgrade edits separately for reconciliation. Rollback does not carry those edits back automatically.

## Third-party review

`pnpm check:licenses --json` writes the platform, architecture, lockfile SHA-256 and a sorted package inventory to stdout. Review it on each distribution target after lockfile updates. The command fails on missing direct dependencies, unreviewed license families and new LGPL packages outside the known libvips packages. It reads pnpm's installed production dependency graph. Packages selected by peers can appear in that graph.

| Declared license | Linux x64 package versions | Distribution review |
| --- | ---: | --- |
| MIT, ISC, BSD-3-Clause, 0BSD, BlueOak-1.0.0 | 161, 3, 2, 1, 1 | Preserve applicable copyright, license and disclaimer text. Lucide also includes an MIT notice for inherited icons. |
| Apache-2.0 | 10 | Include the license and applicable NOTICE files. Document changes to redistributed components. |
| OFL-1.1 | 1 | Keep Inter's font license. Check reserved font names before distributing a modified font. |
| CC-BY-4.0 | 1 | Keep attribution and license information for caniuse-lite. Indicate changes. |
| LGPL-3.0-or-later | 1 | Review the platform-specific sharp/libvips binary and its bundled libraries. Before distributing an image, verify corresponding source availability, notices and the user's ability to replace the library. |

The Linux x64 run found 181 package versions across nine declared license families. Review bundled resources separately. Preserve the [Liberation font notice](../public/fonts/LICENSE.txt), pdfmake's Roboto font terms (OFL 1.1 in the installed font metadata), Inter's license and the [CWE and OWASP attribution](../lib/catalog.json). The inventory alone does not cover a base OS image, all vendored components or other platforms. This review leaves the project's own license undecided.

## Container verification status

The frozen pnpm installation succeeded from a clean source archive using the local package cache. The standalone build passed setup, font serving, restart, login, library access and backup verification on loopback. The Dockerfile build stopped while Corepack fetched pnpm. A second offline container attempt exhausted the local Docker storage quota. Repeat the Compose job on a runner with registry access and adequate build storage before claiming Docker readiness. No release was published.
