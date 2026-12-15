# Start on macOS

This is a source package. Install Node.js 22 or newer; it does not bundle a macOS runtime.

Open Terminal in the extracted project folder and run:

```sh
node scripts/serve.mjs
```

Open http://127.0.0.1:4173/. Keep this terminal open. For the background launcher, run:

```sh
bash scripts/mac-launch.sh start
```

To stop that background service:

```sh
bash scripts/mac-launch.sh stop
```

The `.command` shortcuts are also included. If the extracted files are not executable, use the Bash commands above. No npm installation is required. Export an exam backup before changing browser, computer or port.
