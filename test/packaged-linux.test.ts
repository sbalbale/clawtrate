// The Linux launch check's own reading (e2e-packaged/linux.ts): the session it refuses to run in,
// what it says when Chromium found no sandbox, and how it reads a desktop entry and the processes
// under the app.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { describe, expect, it } from "vitest";
import {
  confinement,
  desktopEntry,
  linuxSessionProblem,
  processTree,
  sandboxRefusal,
  stillRunning,
} from "../e2e-packaged/linux.ts";

describe("the Linux launch check", () => {
  it("#6985: runs only on an X server and a session bus of the run's own", () => {
    const own = "unix:path=/tmp/dbus-0123456789,guid=00112233445566778899aabbccddeeff";
    expect(linuxSessionProblem({ DISPLAY: ":99", DBUS_SESSION_BUS_ADDRESS: own }, 1000)).toBeNull();
    // With no bus at all the app reaches nothing of the account's.
    expect(linuxSessionProblem({ DISPLAY: ":99" }, 1000)).toBeNull();
    expect(linuxSessionProblem({ DBUS_SESSION_BUS_ADDRESS: own }, 1000)).toMatch(/xvfb-run -a/);
    for (const account of [
      "unix:path=/run/user/1000/bus",
      "unix:guid=00112233445566778899aabbccddeeff,path=/run/user/1000/bus",
      `${own};unix:path=/run/user/1000/bus`,
    ])
      expect(
        linuxSessionProblem({ DISPLAY: ":99", DBUS_SESSION_BUS_ADDRESS: account }, 1000),
        account,
      ).toMatch(/dbus-run-session/);
    expect(
      linuxSessionProblem(
        {
          DISPLAY: ":99",
          XDG_RUNTIME_DIR: "/var/run/me",
          DBUS_SESSION_BUS_ADDRESS: "unix:path=/var/run/me/bus",
        },
        1000,
      ),
    ).toMatch(/dbus-run-session/);
  });

  it("#6985: says that Chromium stopped for want of a sandbox, in words of its own", () => {
    for (const line of [
      "[1:1:FATAL:setuid_sandbox_host.cc] The SUID sandbox helper binary was found, but is not configured correctly. Rather than run without sandboxing I'm aborting now. You need to make sure that /tmp/x/chrome-sandbox is owned by root and has mode 4755.",
      "[1:1:FATAL:zygote_host_impl_linux.cc] No usable sandbox! If you are running on Ubuntu 23.10+ or another Linux distro that has disabled unprivileged user namespaces with AppArmor, see /tmp/x. If you want to live dangerously and need an immediate workaround, you can try using --no-sandbox.",
    ]) {
      const said = sandboxRefusal(`[engine agents] scripted\n${line}\n`);
      expect(said).toMatch(/chrome-sandbox to root with mode 4755/);
      expect(said).toMatch(/Never --no-sandbox\.$/);
      expect(said).not.toContain("/tmp/x");
    }
    expect(sandboxRefusal("[engine agents] scripted\n")).toBeNull();
  });

  it("#6985: reads the keys of a desktop entry's own group, the first of each", () => {
    const entry = desktopEntry(
      [
        "[Desktop Entry]",
        "Name=Clawtrate",
        "Exec=/opt/Clawtrate/clawtrate -- %u",
        "# MimeType=text/plain",
        "MimeType=x-scheme-handler/clawtrate;",
        "Name[fr]=Clawtrate",
        "Name=Another",
        "",
        "[Desktop Action new]",
        "Exec=/elsewhere",
      ].join("\n"),
    );
    expect(Object.fromEntries(entry)).toEqual({
      Name: "Clawtrate",
      Exec: "/opt/Clawtrate/clawtrate -- %u",
      MimeType: "x-scheme-handler/clawtrate;",
      "Name[fr]": "Clawtrate",
    });
  });

  it.runIf(process.platform === "linux")(
    "#6985: finds every process under the app, at any depth, and sees each one end",
    async () => {
      // A child that starts a grandchild which ends a moment later, as Chromium's zygotes start
      // the renderers.
      const grandchild = "setTimeout(() => {}, 1500)";
      const child = spawn(
        process.execPath,
        [
          "-e",
          `require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(grandchild)}], { stdio: "ignore" }); setInterval(() => {}, 1000)`,
        ],
        { stdio: "ignore" },
      );
      const ended = once(child, "exit");
      try {
        await expect.poll(() => processTree(child.pid!).length).toBe(2);
        const tree = processTree(child.pid!);
        expect(tree[0]!.pid).toBe(child.pid);
        expect(tree[1]!.command).toContain(grandchild);
        expect(stillRunning(tree)).toEqual(tree.map(({ pid }) => pid));
        // A process with the same PID that started at another time is another process.
        expect(stillRunning([{ ...tree[0]!, start: "0" }])).toEqual([]);
        expect(confinement(child.pid!).nspid[0]).toBe(child.pid);
        await expect.poll(() => stillRunning(tree), { timeout: 10_000 }).toEqual([child.pid]);
        child.kill();
        await ended;
        expect(stillRunning(tree)).toEqual([]);
      } finally {
        child.kill("SIGKILL");
      }
    },
  );
});
