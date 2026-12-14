# bmanga-core

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

**Turn an authorized local manga or comics folder into a local-first,
self-hosted web library with a searchable shelf, reader, and reading progress.
The supplied Compose profile mounts the source library read-only.**

[5-minute GHCR trial](#5-minute-ghcr-trial) ·
[Report a bug][bug-report] · [Ask a question][discussions] · [Roadmap](https://github.com/zzzcws/bmanga-core/discussions/17)

[![Alpha release](https://img.shields.io/github/v/release/zzzcws/bmanga-core?include_prereleases&sort=semver&label=alpha)](https://github.com/zzzcws/bmanga-core/releases/tag/v0.1.0-alpha.9)
[![CI](https://github.com/zzzcws/bmanga-core/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/zzzcws/bmanga-core/actions/workflows/ci.yml)
[![Container](https://img.shields.io/badge/GHCR-linux%2Famd64-2496ED?logo=docker&logoColor=white)](https://github.com/zzzcws/bmanga-core/pkgs/container/bmanga-core)
[![License](https://img.shields.io/github/license/zzzcws/bmanga-core)](LICENSE)

> [!WARNING]
> bmanga-core is an **alpha preview**. The published container currently supports
> **Linux/amd64 only** and should not be exposed directly to the Internet.

> [!NOTE]
> The `v0.1.0-alpha.9` image includes an English / 简体中文 / 日本語
> interface selector. It changes interface copy only; it does not translate book
> contents or catalog metadata. Simplified Chinese remains the safe default until
> a language is selected explicitly.

Choose paper, night, or system colors and adjust cover size in Reading settings.
Search across chapter groups, switch chapters inside the reader, or continue
with another local work by the same creator. On phones, open **Tools** to change
the layout or jump to a page. [Reader guide](docs/features/reader-and-detail.md)

![Desktop home · paper](docs/assets/home-desktop.png)

<details>
<summary>More views: night mode, compact shelf and phone reader</summary>

![Desktop library · night](docs/assets/library-desktop.png)

| Phone library | Phone reader · Tools |
| :---: | :---: |
| ![Phone library](docs/assets/library-mobile.png) | ![Phone reader · Tools](docs/assets/reader-mobile.png) |

</details>

_These English screenshots use fictional books. Choose your language in Settings. No books or demo archives are included._

## What the public core does

- Indexes authorized local image folders and supported image archives into a
  local SQLite catalog.
- Provides a web shelf, catalog search, work details, an image reader, and local
  reading progress.
- [Auto-fit long strips and responsive series details](docs/features/reader-and-detail.md)
  preserve width-based image quality, reading position, and directory state.
- Keeps source-library mounts read-only in the supplied Compose profile; display
  metadata overrides do not rename or rewrite source files.
- Runs without provider accounts or online-provider integrations. Core catalog
  and reading workflows do not require a non-essential external service.
- Includes bounded runtime diagnostics and a source-only, read-only import-plan
  tool for comparing intake and library trees.

### Supported input boundary

| Input | Alpha public core |
| --- | --- |
| Image folders | Supported |
| ZIP/CBZ image archives | Supported |
| One-level nested ZIP image archives | Supported |
| Image-based EPUB | Supported through the Go-native ZIP reader |
| PDF, including PDF inside ZIP | Not included |
| 7z | Not included |
| MOBI conversion | Not included |
| Online providers, downloads, or sync adapters | Absent |

Unsupported formats are intentionally rejected or skipped rather than silently
routed through private helpers. See
[`docs/architecture/public-core-boundary.md`](docs/architecture/public-core-boundary.md)
for the complete boundary.

## 5-minute GHCR trial

**1. Prepare the library.** Use Docker with Compose on Linux/amd64. For a first trial, put one authorized CBZ or ZIP in a folder, e.g. `/books/Example.cbz`.

```sh
git clone https://github.com/zzzcws/bmanga-core.git
cd bmanga-core
cp config/compose.env.example .env
cp config/libraries.example.json config/libraries.json
```

**2. Edit `.env`.** Set `BMANGA_LIBRARY_PATH` to the absolute host folder (e.g. `/books`). Replace `BMANGA_AUTH_PASSWORD` and `BMANGA_SESSION_SECRET` with **different** random values. Run `openssl rand -hex 32` once for each. Keep the default user `bmanga`.

**3. Choose one image.** For archives, set `BMANGA_IMAGE=ghcr.io/zzzcws/bmanga-core:0.1.0-alpha.9` in `.env` and run `docker compose --profile tools pull`. There is no `latest` tag.

For image folders such as `/books/Example/001.jpg`, keep `BMANGA_IMAGE=bmanga:local` and run `docker compose build bmanga` instead. The fix for opening scanned folders is on `main` and is missing from alpha.9.

**4. Scan and start.** Both services use the same image. The scanner reads your files and writes the catalog to the `bmanga-data` volume.

```sh
docker compose --profile tools run --rm scan
docker compose up -d bmanga
```

Open <http://127.0.0.1:8765> on the Docker host. Sign in with `bmanga` and your password. If the shelf is empty, check the path and file type, then rerun the scan command. Run `docker compose down` to stop and keep your data.

## Early testers wanted

The project is looking for honest feedback from people who already maintain an
authorized local manga or comics library. A useful first test is small:

1. Time the setup and first scan on Linux/amd64.
2. Try one or more supported input types.
3. Check shelf navigation, reading progress, and reader behavior on desktop or
   mobile.
4. Tell us what was confusing, slow, or broken.

[Open a bug report][bug-report], [suggest a feature][feature-request], or
[start a discussion][discussions].
Do not attach copyrighted media, credentials, private hostnames, absolute
library paths, or unredacted logs. Security reports belong in the private
channel described in [`SECURITY.md`](SECURITY.md).

## Build from a clean checkout

Source builds require Go 1.27.5 or later and Node.js 24 or later. CI and the
container build currently use the reviewed Node.js 24.19.0 toolchain exactly.

```sh
node tools/build-web-assets.mjs --ci
go test ./...
go vet ./...
mkdir -p out
CGO_ENABLED=0 go build -buildvcs=false -mod=readonly -trimpath \
  -o out/bmanga ./cmd/bmanga-go
CGO_ENABLED=0 go build -buildvcs=false -mod=readonly -trimpath \
  -o out/bmanga-scan ./cmd/bmanga-scan
```

Build the local container with:

```sh
docker build -t bmanga:local .
```

The frontend build uses the committed npm lockfile and writes ignored output to
`web/v2`. The final container contains the two static Go binaries, generated web
assets, and the reviewed license bundle; it contains no Python runtime or
Node.js/npm runtime, or document/archive helper packages.

## Local-only workflows

- **Presentation metadata overrides** store title, creator, series label, and
  language overrides in SQLite without changing source files. See
  [`docs/features/metadata-overrides.md`](docs/features/metadata-overrides.md).
- **Runtime diagnostics** expose bounded uptime, database-availability, and
  application-cache aggregates without paths or underlying error text. See
  [`docs/features/runtime-diagnostics.md`](docs/features/runtime-diagnostics.md).
- **Read-only import planner** hashes explicitly selected intake and library
  trees and writes a private JSON review plan. It has no apply, move, overwrite,
  quarantine, or delete action. It is a source tool and is not in the alpha
  container. See [`docs/read-only-import-planner.md`](docs/read-only-import-planner.md).

## Repository map

- `cmd/bmanga-go` — service entry point and authentication boundary.
- `cmd/bmanga-scan` — explicit, source-agnostic catalog scanner.
- `cmd/bmanga-import-plan` — bounded, read-only intake/library comparison.
- `internal/prototype` — catalog, reader, review, and local-state APIs.
- `web-v2` — React/Vite interface and tests.
- `tools/build-web-assets.mjs` — locked V2 production asset builder.
- `Dockerfile` and `compose.yaml` — clean-checkout Linux/amd64 deployment profile.
- `docs/releasing.md` — privacy, supply-chain, and release evidence gates.

## Safety, content, and release boundary

bmanga-core does not bundle importable books, standalone cover images, account
credentials, provider sessions, or sample archives. It is not intended to bypass
authentication, DRM, access controls, or provider terms. Operators are responsible
for using only material they are permitted to access.

The supplied Compose profile binds HTTP to `127.0.0.1`, mounts the source
library read-only, drops Linux capabilities, and runs the scratch image as
numeric user `65532:65532`. These are deployment constraints, not a claim that
every environment or untrusted archive is safe. If remote access is required,
use an authenticated TLS reverse proxy and set `BMANGA_COOKIE_SECURE=1`.

Public source and published artifacts have separate gates. Tagged alpha images
are built from an immutable commit, inspected and smoke-tested, and published
with an image SBOM, GitHub build provenance, and a keyless signature. The
founding maintainer's initial-content publication authority is recorded in
[`docs/first-party-rights.md`](docs/first-party-rights.md); the checked-in
third-party mapping and technical review records live under [`LICENSES/`](LICENSES/).
Those records are not legal advice.

## Project links

- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Support](SUPPORT.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Maintainers and governance](MAINTAINERS.md)
- [Changelog](CHANGELOG.md)
- [Apache-2.0 project license](LICENSE)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [Third-party license bundle](LICENSES/README.md)

[bug-report]: https://github.com/zzzcws/bmanga-core/issues/new?template=bug_report.yml
[feature-request]: https://github.com/zzzcws/bmanga-core/issues/new?template=feature_request.yml
[discussions]: https://github.com/zzzcws/bmanga-core/discussions
