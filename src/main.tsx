import React from "react";
import ReactDOM from "react-dom/client";
import { isTauri } from "@tauri-apps/api/core";
import App from "./App";
import { initStorage } from "./storage/bootstrap";

// Plain `pnpm dev` in a browser has no SQLite; screens must still render there.
// Registered parts must be loaded before any screen draws a character.
const ready = isTauri() ? initStorage().catch((e) => console.error("Failed to initialize storage", e)) : Promise.resolve();

ready.then(() => ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
));
