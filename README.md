# Ordinata

Ordinata estimates unknown parameters from measurements. For example, if you have several points on a line, it can estimate the slope and intercept while giving more weight to the more precise observations.

**[Fit your readings in the browser](https://draconitic.com/ordinata/run/)**: paste x, y and the uncertainty of y, or drag a point.

[![Eight readings with error bars, the fitted line and the band of uncertainty around it](docs/images/fit.png)](https://draconitic.com/ordinata/run/)

Each run of the command-line tool saves the inputs, fitted values, uncertainty estimates and checksums in a folder you can share. Anyone with Ordinata can check that folder offline. Measurements, estimates and synthetic samples remain distinct throughout the report.

## Download and try the demo

Download [Ordinata 0.1.0](https://github.com/draconitic-labs/ordinata/releases/tag/v0.1.0) for your system and save `SHA256SUMS` in the same folder. No installer is required.

The `demo` command fits built-in synthetic data and writes a new folder called `demo-bundle`. The next command, `verify`, checks the bundle's internal consistency without executing its contents. This check cannot establish who produced the bundle or whether the model is scientifically sound. Version 0.1 bundles carry no signature.

### Windows x86_64

Download `ordinata-0.1.0-x86_64-pc-windows-gnullvm.zip`. Check the ZIP's SHA-256 hash against `SHA256SUMS` and extract it. Keep `libunwind.dll` beside `ordinata.exe`. Windows SmartScreen may ask before the first run because the executable is unsigned.

```powershell
cd ordinata-0.1.0-x86_64-pc-windows-gnullvm
.\ordinata.exe demo --out demo-bundle
.\ordinata.exe verify demo-bundle
```

The ZIP also contains the documentation, reference examples, CycloneDX software bills of materials and dependency license notices.

### Linux x86_64

Download `ordinata-0.1.0-x86_64-unknown-linux-gnu.tar.gz`. The binary was built on Ubuntu 22.04 and needs glibc 2.35 or newer. Check that the first command reports `OK` for your archive before extracting it.

```sh
sha256sum -c SHA256SUMS --ignore-missing
tar -xzf ordinata-0.1.0-x86_64-unknown-linux-gnu.tar.gz
cd ordinata-0.1.0-x86_64-unknown-linux-gnu
./ordinata demo --out demo-bundle
./ordinata verify demo-bundle
```

The Linux archive contains the binary, this README, `LICENSE` and `THIRD-PARTY-NOTICES.html`.

## Fit a project

Ordinata matches rows in the design and observation files by ID. Use `validate` to check the project before solving it. Give `solve` a new output directory. You can verify that directory directly or check a ZIP of the bundle.

```text
ordinata validate <project.json> [--json]
ordinata solve <project.json> --out <new-directory> [--observed-at <RFC3339>] [--json]
ordinata verify <bundle-directory-or-zip> [--json]
ordinata demo --out <new-directory> [--observed-at <RFC3339>]
```

The [exact-recovery example](fixtures/exact-recovery/PROVENANCE.md) derives the expected fit by hand. The [file formats](docs/FILE-FORMATS.md) describe the inputs and the files each run produces.

## How the fit works

Ordinata solves weighted linear least squares by singular value decomposition. You can add a diagonal Tikhonov penalty, also called ridge regularization, to limit how far the estimates move from a prior. Set its strength, lambda, directly or let generalized cross-validation choose from a fixed grid.

The report gives the rank, conditioning, residuals and effective degrees of freedom. Where the model supports uncertainty intervals, it can calculate them analytically or estimate them by resampling residuals with a fixed seed. When it cannot justify an interval, it explains why.

The [numerical model](docs/MODEL.md) explains the calculations and refusal criteria. The [product specification](PRODUCT-SPEC.md) sets the scope. Ordinata handles linear calibration. It does not perform nonlinear optimization, Bayesian inference or differential equation solving. A fit supplies neither a safety assessment nor certification.

## Build and check the source

```sh
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
```

On Windows, [the packaging script](packaging/package.ps1) checks advisories and licenses, builds with remapped paths and stages the pinned runtime. It tests the executable without the toolchain on `PATH`, both before packaging and after extraction. It also validates the reproducible CycloneDX 1.5 files, scans the distribution for private paths and writes a deterministic ZIP and checksums.

```powershell
powershell -File packaging/package.ps1
```

The [release workflow](.github/workflows/release.yml) builds both packages. Linux uses the same path remapping and distribution scan. Both jobs test the extracted program outside the source tree. A `v*` tag creates a draft release with both archives and `SHA256SUMS`. See [Releasing](docs/RELEASING.md).

## License and support

Ordinata uses the [Apache License 2.0](LICENSE). Email [support@draconitic.com](mailto:support@draconitic.com) for support.
