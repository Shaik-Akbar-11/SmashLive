"use client";

import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./globals.css";
import { applyStoredTheme } from "./hooks/use-theme";

// Apply theme before first paint to prevent flash
applyStoredTheme();

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(<App />);
}
