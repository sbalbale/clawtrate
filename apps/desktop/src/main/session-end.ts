import type { App, BrowserWindow } from "electron";

/**
 * Calls `ending` when Windows asks whether its session may end, for a shutdown, a restart or a sign
 * out, and again once it does end. Only windows are told, a hidden one too. Electron passes on no
 * word of a cancel, which Windows does send, so what `ending` starts has to end by itself. Nothing
 * here holds it up.
 */
export function onSessionEnd(app: Pick<App, "on">, ending: () => void): void {
  app.on("browser-window-created", (_event, window: Pick<BrowserWindow, "on">) => {
    window.on("query-session-end", ending);
    window.on("session-end", ending);
  });
}

/**
 * Calls `ending` as Linux begins to shut down or restart: logind says so before the signal that
 * quits the app. Nothing here holds it up. Electron 45 asks logind to say it only for a `shutdown`
 * listener added after powerMonitor's first listener of any kind, which it counts before that one
 * is in place. So one that does nothing comes first.
 */
export function onShutdown(
  power: { on(event: "shutdown", listener: () => void): unknown },
  ending: () => void,
): void {
  power.on("shutdown", () => {});
  power.on("shutdown", ending);
}

/**
 * Calls `ending` as a signal asks the app to quit on Linux, as a logout or `kill` does, Ctrl+C or a
 * terminal closed, where nobody may be at the window to answer a question. Electron quits on these
 * by itself, through `before-quit`, which a question could hold up. A listener of the app's own
 * takes the signal in its place, so `ending` must quit. Each is heard once, as Electron hears it: the
 * same signal again ends the process at once, also when the quit is held up.
 */
export function onQuitSignal(
  proc: { once(signal: "SIGTERM" | "SIGINT" | "SIGHUP", listener: () => void): unknown },
  ending: () => void,
): void {
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) proc.once(signal, ending);
}
