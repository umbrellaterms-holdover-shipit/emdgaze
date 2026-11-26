# EMDGaze for the browser

Standalone React + Vite port of `scratch/gaze/emdgaze.py` from verified forbanTearny build-0022. Requires Node.js 20.19+ or 22.12+. No backend, accounts, uploads, or paid APIs. Camera frames are processed locally. This tracks head yaw, not actual eye gaze.

## Run on Windows (PowerShell)

1. Extract this source ZIP. Copy your existing `face_landmarker.task` from forbanTearny's configured runtime directory (normally `apex-ignore/runtime/`) into `public/models/face_landmarker.task`. The original build did not contain the model. Alternatively obtain the official Face Landmarker model from https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker#models manually. No model downloads are automated.
2. In the extracted project directory:

```powershell
npm install
npm run dev
```

Open the localhost URL printed by Vite and click Start camera. Install requires network access or an existing npm cache. The model and WASM are served locally; there are no runtime CDN dependencies. R recenters your head position, Escape stops, Fullscreen expands the canvas. Settings accepts original YAML or JSON. See Configuration below.

## Configuration

Edit `public/config.yaml` in development, or `config.yaml` alongside `index.html` in the deployed site or extracted web ZIP. Refresh the browser to load changes. No rebuild is needed when editing the deployed file. In development Vite copies the public file into the next build automatically.

The application loads the YAML before enabling the camera. Browser Settings shows the effective YAML; Apply stores only values that differ from the site configuration. Nested mappings merge, arrays replace. Reset browser overrides immediately clears them and restores site settings. The old full-config localStorage key is intentionally ignored so it cannot mask changes to the YAML; copy any wanted old settings into the editor or file manually. Invalid site configuration prevents camera startup and shows an error.

## Distribute

```powershell
npm run package
```

This creates `emdgaze-web.zip` with the contents of `dist/` at its root. Extract it to a static hosting site (GitHub Pages works); serve it via HTTPS or localhost. Opening index.html as a file is not supported. No npm or Node.js is needed on the recipient's computer. `npm run preview` serves a local build. For offline use, run a local static server; this is not an installable PWA yet. Review model redistribution terms and dependency notices before public distribution.

## Port differences and verification

The original OpenCV solvePnP yaw estimator is replaced by the MediaPipe face transformation matrix, with mirrored camera frames. The mapping, 18-degree range, 0.20 smoothing, moving dot, alignment rings, timers, text, line, and recentering are ported. The yaw sign and scaling need live comparison on a webcam; the two estimators are not numerically equivalent. Motion uses elapsed time (original moves per frame), and smoothing is applied on fresh camera frames. Default background is only bg1 (the Python fallback inadvertently cycles text/dot colors as backgrounds); supply background_sequence to change. Browser fullscreen needs a user gesture. There is no medical efficacy claim.

`npm test` runs pure JS logic tests. Browser integration and webcam must be tested separately. No changes published to forbanTearny.

## Audio
Copy your existing MP3 files to `public/audio/wubwubwub.mp3` and `public/audio/chime.mp3`. The background loops from camera activation until Stop, Escape, camera disconnection, or an application error. The chime triggers once per new alignment, exactly when a ring is created. Set `audio.background_volume` and `audio.chime_volume` in config.yaml (0 to 1). Missing files do not prevent tracking; errors are logged in the browser console. Files are copied to dist/audio automatically. The MP3 files are not supplied.
