const { contextBridge, ipcRenderer: ipc } = require("electron");
contextBridge.exposeInMainWorld("menuBridge", {
  items: (fn) => {
    ipc.on("menu:items", (_, data) => fn(data));
  },
  leave: (fn) => ipc.on("menu:leave", () => fn()),
  size: (height) => ipc.send("menu:size", height),
  choose: (id) => ipc.send("menu:choose", id),
});
contextBridge.exposeInMainWorld("paneBridge", {
  tell: (pane) => ipc.send("pane", pane),
  on: (fn) => ipc.on("pane:glass", (_, on) => fn(on)),
});
