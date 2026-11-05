# Home hero video prototype — FD-1F

The only selected footage is the user-provided Pexels file
`6388432-uhd_3840_2160_25fps.mp4`. No substitute footage, montage, trimming,
retiming or audio was added. The user approved final Human Visual QA on November 5,
2026 (Asia/Seoul), including desktop/mobile, loading transition, composition,
readability, subtitle, CTAs, control removal and the category-section transition.

| Property | Original source | Served derivative |
| --- | --- | --- |
| File | `C:/Users/lenovo/Downloads/6388432-uhd_3840_2160_25fps.mp4` | `/video/home-hero-6388432-1080p.mp4` |
| Container / codec | MP4 / H.264 High, level 5.2 | MP4 / H.264 High, level 4.0 |
| Dimensions | 3840 × 2160 | 1920 × 1080 |
| Frame rate / count | 25 fps / 537 | 25 fps / 537 |
| Duration | 21.48 seconds | 21.48 seconds |
| Pixel format | yuv420p | yuv420p |
| Total bitrate | 6,370,779 bit/s | 1,399,816 bit/s |
| Size | 17,105,543 bytes | 3,758,507 bytes |
| Audio | None | None |
| SHA-256 | `0DF8077F9B892D66F4A4D181418D13CEB8F8AA6667E7D18DE6B756DF70F5A591` | `5BBD1D79260D5E271B3BF5D84571CDF5FA65C808E3B2E9F172C4B75154AE227D` |

The derivative is 78.03% smaller. The source remains unchanged outside the served
asset directory. The existing `/img/fiber/strength-barbell.webp` remains preserved
for mobile, reduced-motion and connection-restricted static modes.

Encoded with the already-installed FFmpeg executable at
`C:/Program Files (x86)/coolcam/bin/ffmpeg.exe`:

```text
ffmpeg -i 6388432-uhd_3840_2160_25fps.mp4 -map 0:v:0 -an
  -vf scale=1920:1080:flags=lanczos -c:v libx264 -preset slow -crf 21
  -pix_fmt yuv420p -profile:v high -level:v 4.0 -movflags +faststart
  -map_metadata -1 -threads 4 home-hero-6388432-1080p.mp4
```

Playback reuses `HomeHeroMedia`: native muted, autoplaying, inline, looping video;
no native controls; always-mounted poster; video is revealed only after `playing`.
Human review requested no playback UI. No playback button, icon, label or tooltip
is rendered; the media stays decorative and reduced-motion users receive the
approved static experience.
Eligibility is unchanged:
at least 960 CSS pixels, no reduced-motion preference, no Save-Data, and no slow-2g/2g
connection signal. Thus the 1024px tablet can play; the 390px mobile prototype uses
the approved poster without requesting video. These are the human-approved FD-1F
behaviors. The English subtitle now
names Gyms, Trainers and Programs through a Hero-local copy override, preserving
the protected common.json bytes. Headline, CTAs, geometry and static-mode styling
are unchanged.

## Matching poster and full-bleed correction

`/video/home-hero-6388432-poster.webp` is decoded from the served MP4's opening
frame, without cropping or resizing: **1920 × 1080, 52,296 bytes**, WebP quality 88.
SHA-256: `8FB7B9F080D5E0E42D9BE772F2EF8BEDC8C9A4F34D75A00FCBDB5F30DD1E3BE9`.

```text
ffmpeg -i public/video/home-hero-6388432-1080p.mp4 -frames:v 1
  -c:v libwebp -quality 88 -compression_level 6
  public/video/home-hero-6388432-poster.webp
```

A native picture source selects it for video-capable widths/motion preferences
before hydration; the fallback image remains the approved static photograph.
Connection restrictions then select static mode through the existing eligibility
effect. Desktop/tablet loading, video failure and autoplay denial retain the
matching video scene instead of switching photographs. The native video poster
uses that same file. Poster and video share the same full-bleed cover geometry,
`center 20%` positioning and color treatment; no extra zoom or transform is added.

The cinematic media layer covers the entire Hero. A continuous directional
gradient provides left-side text coverage and fades toward the right, with no
opaque flat panel or physical video edge at 40%/32%. The original bottom blend
is retained. Mobile/reduced-motion/connection-restricted static modes retain the
original media gutters, crop and overlay. Final human visual approval was supplied
by the user; automated browser checks are separate validation evidence.

The native-browser regression harness is `scripts/test-home-hero-video.cjs`. It
uses an isolated browser context and intercepts all GraphQL traffic. Set
`GYMFLOW_QA_URL` to the local running frontend, `GYMFLOW_QA_BROWSER` to Edge/Chrome,
and `GYMFLOW_QA_PLAYWRIGHT` to an available Playwright module. Run with Yarn.
`--before` captures a baseline; optional `GYMFLOW_HERO_BASELINE` points to its
`results.json` for geometry and protected-region pixel comparisons. Captures are
written to an owned OS temporary directory. Automated captures are evidence for
human QA and do not constitute visual approval.
