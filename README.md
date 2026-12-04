# Multimedia Engineer

![Multimedia Engineer — inspect media, measure compression, explore signals](docs/images/header.svg)

Multimedia Engineer is a local desktop workbench for inspecting image, audio and video files, running controlled conversions, and measuring what compression changes. It puts the source, the encoding settings and the measured result in one workspace. Five interactive lessons connect those results to the underlying signal-processing techniques.

**Windows desktop · Electron + React + TypeScript · Local FFmpeg and FFprobe · Spanish interface**

[Run locally](#run-locally) · [See the experiments](#measure-what-compression-changes) · [Explore the lessons](#explore-the-algorithms) · [Read the architecture](#architecture)

## Inspect and process real media

Open a file to see its container, streams, metadata and technical properties alongside an image preview, video player or waveform. The inspector identifies FFprobe observations and marks unknown fields. Resize the panels, filter properties, and export the inspection as JSON.

| Image inspection                                                                                                                         | Video inspection                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [![Image viewer showing a generated color pattern and its resolution](docs/images/image-inspector.png)](docs/images/image-inspector.png) | [![Video viewer showing a decoded test frame and its resolution](docs/images/video-inspector.png)](docs/images/video-inspector.png) |

![Two-channel waveform and a FLAC encoding form alongside the completed output in the file list](docs/images/audio-processing.png)

_The FLAC workflow shows the source waveform, encoder options and the resulting file in the same workspace._

The application discovers the encoders, decoders, muxers and filters in the installed FFmpeg build. Curated schemas build forms for PNG, JPEG, lossy and lossless WebP, FLAC, PCM16 WAV and H.264/MP4. Each form checks its required encoder and muxer, previews the arguments, and exposes progress, cancellation and diagnostic output where available. Completed conversions can be inspected like their sources.

### Waveforms with bounded memory

FFmpeg groups samples at the source rate and computes per-channel minima and maxima with `astats`. The app parses those records incrementally, retaining extrema and sample counts when it compacts the envelope. The canvas receives a bounded series for the first two channels. This keeps peaks visible and avoids transferring a recording's full PCM buffer to the renderer.

## Measure what compression changes

### Compare at two scales

Compare a generated PNG with the JPEG produced by the app. Sweep across the decoded images, switch to an amplified error map, or select a region in the pixel microscope to read the underlying RGB values and signed errors.

![A/B comparison of a generated PNG and the JPEG encoded from it, with RGB8 metrics](docs/images/image-comparison.png)

| Real JPEG error map                                                                                                                                         | Native pixel microscope                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Amplified RGB differences emphasize the edges and fine detail of the encoded image](docs/images/image-difference.png)](docs/images/image-difference.png) | [![Synchronized source, candidate and difference grids show a native region and its measured RGB error](docs/images/pixel-microscope.png)](docs/images/pixel-microscope.png) |

<details>
<summary>Watch the A/B sweep</summary>

![Animated capture of the real A/B comparison canvas while the split moves](docs/images/ab-sweep.gif)

</details>

FFmpeg decodes both images to RGB24. The comparison checks equal dimensions, then computes MAE, MSE, peak error, changed pixels and channel-level results at native resolution. PSNR uses a peak of 255 and represents zero MSE as infinity. The overview samples a reduced grid for display. The microscope reads up to 128 × 128 pixels from the same native buffers used for measurement. Changing the error-map gain only changes the display. [Image methodology](docs/image-laboratory.md)

### Sweep encoding parameters

Run up to 24 PNG, JPEG and WebP configurations sequentially from one reference. Plot full-file bits per pixel against measured MSE or PSNR, inspect a candidate, and open it directly in A/B. The runner records effective options, SHA-256 hashes, tool versions, file sizes and encoding duration. JSON and CSV exports preserve the measurements for analysis. Each run saves its outputs and a report, including partial results after cancellation.

![Rate–distortion plot with completed PNG and JPEG cases and the selected JPEG preview](docs/images/rate-distortion.png)

_The plot shows four encodes of one synthetic source. Encoding duration describes that run and depends on the machine and workload._ [Experiment methodology](docs/rate-distortion-laboratory.md)

## Explore the algorithms

The lessons run locally with generated signals. Their controls expose sampling, reconstruction and error directly. The JPEG lesson can send its original pixels to the experiment runner for a real PNG/JPEG sweep.

| Instrument                                         | What it shows                                                                                                                                                        |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Image quantization](docs/images/quantization.png) | A grayscale ramp, a 1–8 bit uniform quantizer, an optional 4 × 4 Bayer dither and an interactive sample profile.                                                     |
| [Chroma subsampling](docs/images/chroma.png)       | Y′CbCr planes, block-averaged chroma in 4:4:4, 4:2:2 and 4:2:0, and reconstructed pixels on synthetic edges and text.                                                |
| [JPEG by blocks](docs/images/jpeg-blocks.png)      | An orthonormal 8 × 8 DCT, selectable basis functions, coefficient quantization, inverse reconstruction and block error.                                              |
| [Audio sampling](docs/images/audio-aliasing.png)   | Audible aliasing across sample rates, amplitude quantization, sample and spectrum plots, and separate playback of the source, reconstruction and quantization error. |
| [Video prediction](docs/images/video-motion.png)   | A synthetic sequence with a 16 × 16 block, frame-copy and motion-compensated predictions, and the residual after a scene cut.                                        |

| Chroma subsampling                                                                                                                                        | JPEG by blocks                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Chroma lab comparing original and reconstructed color edges with the selected 4:2:0 sample footprint](docs/images/chroma.png)](docs/images/chroma.png) | [![JPEG lesson comparing the original and the reconstructed 8 by 8 block after quantization](docs/images/jpeg-blocks.png)](docs/images/jpeg-blocks.png) |

![Video prediction lesson with the previous frame, current frame, predicted frame and residual](docs/images/video-motion.png)

[Chroma model](docs/chroma-laboratory.md) · [JPEG model](docs/jpeg-block-laboratory.md) · [Visual learning](docs/visual-learning.md)

## Architecture

```text
React workspace                Chromium media + canvas
      │
      ▼
Sandboxed preload              Typed IPC + asset IDs
      │
      ▼
Electron main                  Native dialogs + file authorization
      ├─ Capability registry   Detects the installed engines and their features
      ├─ Operation schemas     Validates settings and builds argument arrays
      ├─ Execution services    Runs FFmpeg/FFprobe with limits and cancellation
      └─ Workspace + reports   Stores local session data and provenance
```

- **Narrow access to the operating system.** The renderer has no Node access. The preload exposes domain operations, and the main process resolves asset IDs and validates requests. Child processes use argument arrays with `shell: false`, timeouts and bounded output.
- **Capability discovery and execution are separate.** Build-specific tool listings inform availability. Typed schemas define the subset of operations the app can validate and invoke safely. Zod checks inputs at the process boundary.
- **Outputs are protected.** Single conversions write to a temporary file beside the requested destination and publish it with an exclusive hard link. Originals and existing destinations are preserved. This requires a filesystem with hard-link support, such as NTFS.
- **Visual state stays local.** React and resizable panels handle instrument layout. The workspace remembers file paths and layout across launches. The app separates these from execution logs and experiment outputs.

[Architecture and IPC](docs/architecture.md) · [Verification record](docs/validation.md)

## Run locally

Tested on **Windows x64 with Node.js 24 LTS**. Clone the repository in PowerShell and install the versions pinned by the lockfile.

```powershell
git clone https://github.com/Javi-LC/Multimedia-engineer.git
cd Multimedia-engineer
npm.cmd ci
npm.cmd start
```

`npm ci` downloads the locked dependencies. `start` builds and launches the production renderer, downloading the Electron runtime on first use if needed. The desktop workspace and synthetic lessons can open without FFmpeg. Install both FFmpeg and FFprobe for file inspection, waveforms, conversion, image comparison and experiments. A build with PNG, MJPEG, WebP and libx264 support covers the main demo workflows. [Node.js releases](https://nodejs.org/en/about/previous-releases) · [FFmpeg downloads](https://ffmpeg.org/download.html)

Put both engines on `PATH`, or select their `bin` folder under **Motores → Configurar carpeta**. For demos or automated runs you can instead set `ME_FFMPEG_PATH` and `ME_FFPROBE_PATH` to the full executable paths. The project also detects binaries under `tools/bin` or `tools/ffmpeg/<build>/bin`. [Tools and licensing](docs/third-party.md)

```powershell
npm.cmd run demo       # Build, generate synthetic image/audio/video, open an isolated demo profile
npm.cmd run dev        # Vite development renderer on 127.0.0.1
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
```

`npm.cmd run package` builds a Windows directory at `release/win-unpacked`. Keep that directory intact to launch the unsigned executable and configure the engines separately. `npm.cmd run test:package` verifies that entry point.

## Scope and limits

- Chromium determines audio and video playback compatibility. H.264/MP4 conversion writes video only.
- Selected DNG files can be previewed through FFmpeg and measured after conversion to RGB8. Image metrics cover RGB samples with equal dimensions and known alignment. Alpha, ICC and HDR are outside that metric domain. SSIM, JPEG AI, and synchronized audio or video comparisons are outside the current implementation.
- Interactive lessons use explicitly defined models. The video lesson does not extract motion vectors from imported footage, and the JPEG lesson's quantization factor is independent of encoder quality controls.
- Experiment runs are bounded, sequential and scoped to one image reference. There is no persistent general-purpose queue or project-file format. Windows is the verified platform.

## Author

**Javi-LC** · Product design and development. Screenshots and animations were captured from the running app with generated media. FFmpeg and FFprobe are external tools. [Third-party notices and scope](docs/third-party.md)
