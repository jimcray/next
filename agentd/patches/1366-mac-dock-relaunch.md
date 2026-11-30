# 1366: macOS settings relaunch opens the bundle (libraos/core#1366)

On macOS, a relaunch after a settings change (network access, local environment) used to hand Electron the bundle's executable, which Electron's relauncher spawns outside LaunchServices. The Dock can keep a tile for such a process that opens `Contents/MacOS/LibraOS Next` in Terminal. The relaunch now runs `/usr/bin/open -n "<bundle>.app" --args ...`, so LaunchServices opens the bundle as Finder and the Dock do. An executable that is not inside a `.app` bundle, and Windows and Linux, relaunch as before. The auto-update relaunch is unchanged: Squirrel.Mac's ShipIt already opens the bundle through LaunchServices.

A relaunch through LaunchServices does not inherit the old process's environment variables, the same as a start from the Dock or Finder.

Upstream files changed:

- `apps/desktop/src/app/DesktopLifecycle.ts`: on macOS, relaunch through `open` on the app bundle.
- `apps/desktop/src/app/DesktopLifecycle.test.ts`: the macOS bundle and non-bundle relaunch; the Linux relaunch test shares their setup.
