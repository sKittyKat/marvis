const { contextBridge, ipcRenderer: ipc } = require("electron");
contextBridge.exposeInMainWorld("marvis", {
  on: (name, fn) => {
    if (["ui", "mark", "clear"].includes(name))
      ipc.on(name, (_, ...args) => fn(...args));
  },
  send: (name, ...args) => {
    if (
      [
        "resize",
        "drag",
        "stop",
        "hide",
        "result",
        "audio",
        "wake",
        "saying",
        "command",
        "next",
        "warm",
        "microphones",
      ].includes(name)
    )
      ipc.send(name, ...args);
  },
  invoke: (name, ...args) => {
    if (
      [
        "voice",
        "settings",
        "set",
        "connect",
        "models",
        "permissions",
        "testAccess",
        "shortcut",
        "startAtLogin",
        "checkUpdates",
        "openLink",
        "openSetup",
        "memory",
        "plans",
        "skills",
        "ears",
        "chat",
      ].includes(name)
    )
      return ipc.invoke(name, ...args);
  },
});
contextBridge.exposeInMainWorld("paneBridge", {
  tell: (pane) => ipc.send("pane", pane),
  on: (fn) => ipc.on("pane:glass", (_, on) => fn(on)),
});
