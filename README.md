# EMDGaze for the browser

Standalone React + Vite port of `scratch/gaze/emdgaze.py` from verified forbanTearny build-0022. Requires Node.js 20.19+ or 22.12+. No backend, accounts, uploads, or paid APIs. Camera frames are processed locally. This tracks head yaw, not actual eye gaze.

## Run on Windows (PowerShell)

1. Extract this source ZIP. Copy your existing `face_landmarker.task` from forbanTearny's configured runtime directory (normally `apex-ignore/runtime/`) into `public/models/face_landmarker.task`. The original build did not contain the model. Alternatively obtain the official Face Landmarker model from https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker#models manually. No model downloads are automated.
2. In the extracted project directory:

```powershell
npm install
npm run dev
```

Open the localhost URL printed by Vite and click Start camera. Install requires network access or an existing npm cache. The model and WASM are served locally; there are no runtime CDN dependencies. Use Recenter to center your head position, Escape to stop, and Fullscreen to expand the canvas. Settings provides visual controls for messages, fonts, positions, colors, motion, tracking, and audio. See Configuration below.

## Configuration

Edit `public/config.yaml` in development, or `config.yaml` alongside `index.html` in the deployed site or extracted web ZIP. Refresh the browser to load changes. No rebuild is needed when editing the deployed file. In development Vite copies the public file into the next build automatically.

The application loads the YAML before enabling the camera. Camera Settings provides the same visual editors as the controller; changes apply live and save only values that differ from the site configuration. Nested mappings merge, arrays replace. Reset browser overrides immediately clears them and restores site settings. The old full-config localStorage key is intentionally ignored so it cannot mask changes to the YAML; copy any wanted old settings into the site configuration file manually. Invalid site configuration prevents camera startup and shows an error.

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

## Live controller and mobile

The camera page is at `/emdgaze/` and the controller at `/emdgaze/#/controller` (append `#/controller` to your deployed app URL). Hash routing works on static hosts without rewrite rules. No backend, accounts, signaling server, or TURN relay is used. Public Google and Cloudflare STUN (stun:stun.l.google.com:19302 and stun:stun.cloudflare.com:3478) discovers network addresses to help devices on different networks connect directly. The STUN provider sees connection metadata such as public IP addresses.

1. Open the HTTPS site on two devices, on the same or different networks. Start the camera on the camera device.
2. On the camera page, choose **Pair controller**, then **Create invitation**. Copy the invitation text and transfer it to the other user using a method of your choice.
3. On the controller page, paste the invitation and choose **Create reply**. Transfer that reply back to the camera user.
4. Paste the reply into the camera page and choose **Connect controller**. Both pages should show **Connected**.
5. Controller sliders update speed, size, head range, smoothing, tolerance, and audio volumes without stopping tracking. Recenter and Stop are also available. Settings persist on the camera device. Camera startup remains a local gesture.

Pairing is manual in both directions because there is no signaling backend. Treat pairing text as private session access. Only settings and status travel between peers; camera frames stay on the camera device. Disconnect closes access; refreshing requires pairing again. Direct WebRTC connectivity depends on browser and network behavior. Public STUN enables connections across many consumer networks, but some NAT combinations, mobile carriers, and firewalls require a TURN relay. This version does not use a relay and cannot guarantee every network combination. Keep both pages visible; switching apps or locking an iPhone may suspend camera, audio, or the connection.

The layout includes touch-sized buttons, 16px form text, safe-area spacing, portrait/landscape controls, and an in-page fullscreen view on iPhone/iPad, with background scrolling locked and an Exit fullscreen button. Other browsers use native fullscreen with an in-page fallback. In-page fullscreen fills the available browser viewport; Safari may retain its browser chrome. Use HTTPS on phones: a computer's HTTP LAN address does not satisfy camera security requirements. Actual iPhone Safari camera/audio and two-device pairing still need hardware verification.

### Pairing diagnostics

Invitation/reply generation waits up to 25 seconds for ICE gathering. If gathering is slow, already collected candidates are retained. The page reports whether a public address was found; local-only addresses may work on the same device or LAN but do not establish cross-network reachability. No candidates produces an explicit error with STUN server error codes when available. A failed STUN request alone does not prove TURN is required. After exchanging both descriptions, an ICE connection failure means no direct path was established; a TURN relay may then be necessary.
## Controller messages, preview, and Firefox permissions

The controller includes a Messages editor (one message per line) and seconds-per-message input. Apply messages live replaces the camera device's list without restarting tracking; a confirmation appears when the camera reports the accepted settings. Unapplied drafts are preserved during incoming status updates. Limits: 100 messages, 500 characters each, 0.1–3600 seconds per message.

The live preview renders the target dot, head-controlled dot, current displayed message, colors, and rings from scene data sent about 12 times per second. It does not stream camera video or audio. It identifies stopped, disconnected, stale, and no-face states. It is a visual monitor of head tracking, not actual eye-gaze measurement.

If Firefox cannot gather addresses without capture permission, expand Firefox permission workaround on either page. On the controller, paste the invitation first, then choose Allow microphone and create reply. It requests audio-only permission, keeps the microphone active during address gathering, and stops all tracks in a finally block on success or error. Nothing is recorded, attached to the peer connection, or transmitted from the microphone. Access may need to be allowed again for another pairing attempt. Denying permission leaves the regular pairing path available in other browsers. The actual Firefox workaround should be verified in the affected browser/profile.

Both pages state that the app processes camera and microphone data locally and never records it. Settings and scene data are shared with the paired controller only.
## Interface layout

The Camera and Controller tabs switch between local camera operation and remote session control. Camera startup, recentering, and fullscreen are grouped above the canvas. Pair a controller opens the guided invitation/reply exchange; Settings opens the shared visual settings panels.

Pairing follows two ordered steps: the camera sends an invitation, then pastes the controller reply; the controller pastes the invitation, then copies its reply back. Copy buttons sit beside the relevant step, with manual text available under View pairing text. Firefox permission help appears beside generation controls. Once connected, setup collapses into a connection bar.

On desktop, the controller monitor and target controls sit next to the message editor. Head tracking and audio adjustments follow below the editor. Small screens stack preview/actions, messages/timing, tracking, then audio. Unsaved message edits are marked, with Apply messages live and Discard edits together. Sliders save immediately.
## Fullscreen rendering

Fullscreen fills the entire viewport with the scene background and overlays the session toolbar, instead of fitting a fixed 1200×800 image inside black bars. Dot positions are mapped to the viewport dimensions, with round dots and readable text. A ResizeObserver repaints on size/orientation changes even before the camera starts. Rendering changes do not alter tracking calibration, motion physics, or saved screen settings. Exiting restores the configured canvas dimensions. iPhone/iPad uses this layout in the in-page fullscreen fallback; Safari may retain browser chrome.
## Persistent controller workspace and complete settings

The controller stores its own complete workspace in `emdgaze-controller-workspace-v1`, separate from camera-side browser overrides. On first use it immediately displays built-in settings while loading site defaults; subsequent visits restore the workspace without needing a client connection. Failed site loading or browser storage access cannot hide the editors, and edits made during loading are preserved. All controls remain editable while disconnected. Committed settings save locally and apply live when connected. Message drafts also survive reloads in a separate controller-only key.

Apply my workspace automatically when a client connects is enabled by default and persists as a preference. The first ready client snapshot triggers a full workspace application, without replacing the saved workspace with the client's settings. Turn it off to connect and inspect a client first, or use Apply workspace to camera explicitly. Use camera settings intentionally replaces the controller workspace and clears an unapplied message draft. Workspaces are browser/origin-specific; clearing site storage removes them.

The controller exposes every configuration field: message list, timing, shuffle, font family and size, text color and centered Y offset; target speed, radius, gutter, color and optional starting X; independent target/head-dot Y percentages; link distance, alignment tolerance, head range and smoothing; canvas width/height and motion frame rate; background interval and sequence; and audio volumes. Number fields commit on blur or Enter. Disabling Shuffle messages immediately restores the written message order, including during an active session. It defaults to enabled for compatibility.

Each named color has a native color picker. Edit built-in color roles in place; add, rename, and remove custom colors. Renaming updates sequence and text/target references together. Colors in use cannot be removed until detached. Background sequences use named selections with swatches, move-up/down controls, add/remove steps, and a seconds-per-background field. Repeated steps are allowed, and at least one step is required.

Additional built-in palette roles (`head`, `head_center`, `link`, `ring`, `guide`) replace the previously hard-coded head-dot, line, and ring colors. `layout.target_y_percent` and `layout.head_y_percent` set display heights from 0 to 100 percent; they do not enable pitch tracking or change horizontal alignment logic. Fullscreen respects these positions and the chosen font size.
## Forward-only thought streaming

The camera page captures ordinary typing automatically, without selecting an input area. Settings fields retain normal editing. Share typing is checked by default and remains the client's choice; the controller cannot enable it. Backspace and Delete cannot edit the stream. The current word is drawn directly in the scene, with controller-adjustable font, color, and Y position. Space/newline fades the word over 1.1 seconds; new letters clear it immediately. On phones, tap the scene or use Keyboard to open the system keyboard. Native composition is accepted on completion; autocorrect and automatic capitalization are disabled for the keyboard input.

When connected with sharing enabled, only newly entered text is sent to the paired controller. Sharing-off or disconnected input is not replayed on reconnection. The controller keeps a readable session history and a separate Live now area with the latest 12 completed words plus the current partial word. History follows the stream when at the bottom; scrolling back holds the reading position and shows Jump to live with an unread completed-word count. The present keeps updating independently. Client-stream boundaries and sharing pauses are marked. History stays in page memory across disconnects, never enters localStorage/workspace configuration, and clears when the controller page is refreshed or closed. A 200,000-character/1,000-block history limit trims oldest text with a visible notice.

Fullscreen controls are hidden until the top control region is hovered or keyboard-focused. Touch users tap the scene to reveal them for three seconds. The current word remains part of the scene, and the in-page fullscreen height adapts to the visual viewport when the mobile keyboard opens. Camera/audio privacy copy now separately explains optional shared typing and session-only typed history.

The built-in named palette includes a full ALLCAPS rainbow plus CYAN, TEAL, LIME, GOLD, CORAL, LAVENDER, NAVY, BROWN, PINK, MAGENTA, PURPLE, WHITE, GRAY, and BLACK. Existing workspaces gain missing defaults while retaining their own color values and background sequence. Camera message drafts use a separate browser-storage key from controller drafts.
