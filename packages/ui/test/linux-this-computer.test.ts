// The app on Linux calls its computer "this computer", the name of its own row in Settings ›
// Computers, as the engine does: on the first screen, in New bot's line where this computer may not
// make bots, in Settings › Notifications, and where nobody can say yes to a code for this
// computer's own address. Where to get a code names each system's row. On a Mac and on Windows the
// words stay "this Mac" and "this PC".
import {
  initialState,
  type ClawtrateBridge,
  type ConnectionState,
  type HostInfo,
} from "@clawtrate/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BridgeProvider } from "../src/bridge.tsx";
import { ConnectScreen } from "../src/ConnectScreen.tsx";
import { atStart } from "../src/format.ts";
import { OTHER_WORDS } from "../src/OtherComputer.tsx";
import { machinesOf } from "../src/setup/MachinesSection.tsx";
import { WHERE_WORDS } from "../src/WhereCode.tsx";

/** Each system's browser, as its user agent starts. */
const AGENTS = {
  linux: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko)",
  darwin: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)",
  win32: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)",
} as const;
type Platform = keyof typeof AGENTS;
const PLATFORMS = Object.keys(AGENTS) as Platform[];

/** This computer's row in Settings › Computers on `platform`, before its engine has named it. */
const row = (platform: Platform) =>
  atStart(machinesOf(initialState.connection, [], platform)[0]!.name);

afterEach(() => void vi.unstubAllGlobals());

/**
 * The first screen's line while this computer's engine starts, in a browser that says `agent`, on
 * a host that says `platform` (the desktop app) or none (the web preview).
 */
function starting(agent: string, platform?: Platform, said: Partial<ConnectionState> = {}) {
  vi.stubGlobal("navigator", { userAgent: agent });
  const connection: ConnectionState = {
    ...initialState.connection,
    status: "connecting",
    ...said,
  };
  const info: HostInfo = {
    kind: platform === undefined ? "web" : "desktop",
    version: "1.0.0",
    engine: true,
    ...(platform && { setup: { platform } }),
  };
  const bridge = {
    info,
    getState: () => ({ ...initialState, connection }),
    subscribe: () => () => {},
    send: async () => {},
    invoke: () => new Promise(() => {}),
  } as unknown as ClawtrateBridge;
  const html = renderToStaticMarkup(
    createElement(BridgeProvider, {
      bridge,
      children: createElement(ConnectScreen, { connection }),
    }),
  );
  return /<h2 role="status">([^<]*)<\/h2>/.exec(html)?.[1];
}

describe("the first screen, while this computer's engine starts", () => {
  it("#6985: the Linux app says Starting Clawtrate on this computer, as its row in Settings › Computers is named", () => {
    expect(row("linux")).toBe("This computer");
    for (const agent of Object.values(AGENTS))
      expect(starting(agent, "linux")).toBe("Starting Clawtrate on this computer…");
  });

  it("#6985: the Mac and Windows apps say this Mac and this PC by the host's system, whatever the browser says", () => {
    for (const agent of Object.values(AGENTS)) {
      expect(starting(agent, "darwin")).toBe("Starting Clawtrate on this Mac…");
      expect(starting(agent, "win32")).toBe("Starting Clawtrate on this PC…");
    }
  });

  it("#6985: in a browser, whose host says no system, it goes by the user agent: Linux's is this computer", () => {
    expect(starting(AGENTS.linux)).toBe("Starting Clawtrate on this computer…");
    expect(starting(AGENTS.darwin)).toBe("Starting Clawtrate on this Mac…");
    expect(starting(AGENTS.win32)).toBe("Starting Clawtrate on this PC…");
    // A system it can't tell is this computer too, as everywhere else in the app.
    expect(starting("Node.js/26")).toBe("Starting Clawtrate on this computer…");
  });

  it("#6985: once the engine has named this computer, Linux's is this computer as well", () => {
    const named = { linux: "this computer", darwin: "this Mac", win32: "this PC" } as const;
    for (const platform of PLATFORMS)
      expect(starting(AGENTS[platform], platform, { computer: named[platform] })).toBe(
        `Starting Clawtrate on ${named[platform]}…`,
      );
    // Another computer in use: this one, as the app said it before it went there.
    const other = { name: "studio", host: "studio.example.net", current: true };
    expect(
      starting(AGENTS.linux, "linux", {
        computer: "studio",
        otherComputer: { ...other, here: "this computer" },
      }),
    ).toBe("Starting Clawtrate on this computer…");
  });
});

describe("where to get a setup code", () => {
  it("#6985: names the other computer's own row on every system: This Mac, This PC or This computer", () => {
    const rows = PLATFORMS.map(row);
    expect(rows).toEqual(["This computer", "This Mac", "This PC"]);
    const path =
      "Settings › Computers › This Mac, This PC or This computer › Connect a phone or computer";
    expect(OTHER_WORDS.openThereLine).toBe(`On the other computer: ${path}, then Copy code.`);
    expect(WHERE_WORDS.getLine).toBe(
      `On the other computer, open Clawtrate and go to ${path}. Press Make a code, then Copy code.`,
    );
  });
});
