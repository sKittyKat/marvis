const { contextBridge, ipcRenderer: ipc } = require("electron");
const hears = (name) => (fn) => ipc.on("pop:" + name, (_, ...args) => fn(...args));
contextBridge.exposeInMainWorld("popBridge", {
  show: hears("show"),
  picture: hears("picture"),
  enter: hears("enter"),
  leave: hears("leave"),
  type: hears("type"),
  float: hears("float"),
  near: hears("near"),
  reach: (him) => ipc.send("pop:reach", him),
  size: (height) => ipc.send("pop:size", height),
  close: () => ipc.send("pop:close"),
  drag: (state) => ipc.send("pop:drag", state),
  act: (what, value) => ipc.send("pop:act", what, value),
});
contextBridge.exposeInMainWorld("paneBridge", {
  tell: (pane) => ipc.send("pane", pane),
  on: (fn) => ipc.on("pane:glass", (_, on) => fn(on)),
});
