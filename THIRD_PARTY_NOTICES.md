# Third-Party Notices

This project (`dsh-go-bridge`) is licensed under the MIT License (see `LICENSE`).
It redistributes or depends on the following third-party open-source components:

---

## 1. scrcpy (`scrcpy-server v3.3.3`)

- **Repository**: https://github.com/Genymobile/scrcpy
- **Bundled Binary Paths**:
  - `resources/scrcpy/scrcpy-server.jar`
  - `packages/dsh-plugin-go-bridge-pc/resources/scrcpy/scrcpy-server.jar`
- **SHA-256**: `7e70323ba7f259649dd4acce97ac4fefbae8102b2c6d91e2e7be613fd5354be0`
- **Copyright**: Copyright (C) 2018 Genymobile; Copyright (C) 2018-2026 Romain Vimont
- **License**: Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0)

> Licensed under the Apache License, Version 2.0 (the "License");
> you may not use this file except in compliance with the License.
> You may obtain a copy of the License at
>
>     http://www.apache.org/licenses/LICENSE-2.0
>
> Unless required by applicable law or agreed to in writing, software
> distributed under the License is distributed on an "AS IS" BASIS,
> WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
> See the License for the specific language governing permissions and
> limitations under the License.

The bundled `scrcpy-server.jar` is an unmodified official release binary from `Genymobile/scrcpy`.

---

## 2. Tango ADB (`@yume-chan/*`)

- **Repository**: https://github.com/yume-chan/ya-webadb
- **Packages Used**:
  - `@yume-chan/adb`
  - `@yume-chan/adb-scrcpy`
  - `@yume-chan/adb-server-node-tcp`
  - `@yume-chan/scrcpy`
  - `@yume-chan/stream-extra`
  - `@yume-chan/scrcpy-decoder-webcodecs`
- **License**: MIT License

---

## 3. yuv-canvas (bundled transitively in `lib/client.js`)

- **Repository**: https://github.com/brion/yuv-canvas
- **Copyright**: Copyright (c) 2014-2024 Brooke Vibber
- **License**: MIT-style License (preserved in `lib/client.js`)

---

## 4. ws

- **Repository**: https://github.com/websockets/ws
- **Copyright**: Copyright (c) 2011 Einar Otto Stangvik
- **License**: MIT License

---

## 5. Shizuku (Not Bundled / Not Invoked)

- **Repository**: https://github.com/RikkaApps/Shizuku
- **License**: Apache License, Version 2.0
- **Note**: Not bundled and not invoked by `dsh-go-bridge` v0.2.0. On-demand wireless ADB activation and port detection in this plugin operate without Root or Shizuku. Only host `dsh-Go`'s own optional `android_shell` tool may independently use a user's pre-installed Shizuku environment when enabled inside `dsh-Go` settings.
