# Wavy Things

A playful playground for curious ears. An illustrated browser lab for learning guitar effects through listening, measurement, and experimentation.

## Run locally

Install Node.js 22 LTS or newer. Extract the source ZIP, then open a terminal in the extracted `wavy-things` folder.

### Desktop app

```sh
npm ci
npm run desktop
```

This builds Wavy Things and opens a native Electron window directly on Drift. The first desktop launch downloads the matching Electron runtime for your system. After opening the window, press Space or click Play. D toggles Dry/Wet and B toggles bypass when focus is outside the controls. Desktop runs locally and uses your computer’s audio output. This source ZIP does not contain a signed installer.

### Browser version

```sh
npm ci
npm run dev
```

Open http://localhost:3000/ on the computer running Vite. Drift (Chorus) is at http://localhost:3000/#effect/drift and the virtual pedalboard is at http://localhost:3000/#board. Cloud localhost requires the Cloud browser or a working port forward. Press Play inside an effect or pedalboard page to start audio. To check audio routing, choose Pure sine wave and watch the OUT meter. A moving meter measures the browser graph before the device output.

```sh
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

To use installed Chromium, set `CHROMIUM_PATH=/usr/bin/chromium` when running the browser suite. Browser tests measure the live output, compare dry and wet signals, and check source continuity, controls, preset persistence, pedalboard behavior and responsive layout.

## Audio and measurement

- `src/audio.ts` owns the browser graph, source transport, mono downmix, parameter messaging, audio-file decoding and microphone lifecycle. The source feeds a serial collection of worklets. Each worklet exposes independent input, output and internal-signal taps. Dry/Wet comparison and global bypass route around the chain without interrupting source playback.
- `public/dsp/core.js` contains reusable, sample-rate-aware DSP. `public/dsp/worklet.js` processes audio blocks and publishes lower-rate telemetry for the notebook and illustrations. Parameter and bypass transitions use exponential interpolation. Discrete topology and algorithm selections update at audio-block boundaries.
- `src/plots.tsx` reads Web Audio time-domain data and the 4,096-point FFT from the selected tap. The paired plots share scales. Before audio starts the notebook renders a source excerpt through the same DSP and labels it as a rendered preview. Transfer functions and simulated impulse responses are identified in Effect detail.
- `src/content.ts` defines controls, mathematical descriptions, original tone study presets and experiments. `src/art.tsx` contains original SVGs and lightweight telemetry-driven movement. The illustrations are visual metaphors.
- Audio remains in the browser. Local storage persists preset parameters and routing. A/B and blind comparison are available on the pedalboard. Waveform and spectrum taps are upstream of master volume and protection. The separate OUT meter is downstream of both.

## Algorithms

| Family | Signal model |
| --- | --- |
| Overdrive, distortion, fuzz | Driven tanh, hard clamp or steep tanh with optional bias, DC blocking, low-pass tone and gain |
| Compressor | Peak-envelope detector, dB-domain threshold and ratio, attack/release, makeup and a compound sustain control |
| Chorus and vibrato | Interpolated moving delay tap, with an optional dry contribution |
| Delay | Circular buffer, damped bounded feedback, variable taps and overlapping octave-up grains |
| Reverb | Damped parallel feedback combs, serial all-pass diffusion and pre-delay |
| Tremolo | LFO-modulated gain |
| Phaser | Swept first-order all-pass cascade summed with dry signal |
| Wah | Resonant state-variable filter |
| Looper | Circular record/play buffer with additive overdub and one undo snapshot |

## Add an effect

Add a parameter schema and defaults to `src/content.ts`, then implement the effect in `PedalDSP`. Use the worklet's second output for a useful internal signal and extend telemetry only if needed. Register a collection entry in `src/main.tsx`, add its illustration in `src/art.tsx`, and add a DSP test for the behavior it teaches.

## Limits

The built-in instrument examples are original synthesized guitar and bass phrases. Amp, cabinet, room and pedal models are educational approximations. My Pedalboard maps your equipment to generic modules. The suggested artist chains are style studies built around original phrases.

The audio graph is mono. Reverb spaces share a delay-network topology. Delay uses simplified models of BBD bandwidth, tape drift and pitch shifting. Hard clipping can alias. This version has a 30-second looper with one level of undo and keeps recorded audio in memory. Switching to a different chain can discard a removed looper's recording. Live input needs a secure origin and browser permission. Headphones prevent the physical monitoring loop that a microphone and speakers can create. Level matching uses a bounded RMS estimate, so different sounds can still differ in perceived loudness.
