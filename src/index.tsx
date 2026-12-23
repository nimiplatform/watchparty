import "@nimiplatform/app-shell/runtime";
import "@mantine/core/styles.css";
import "./index.css";

import React from "react";
import { createRoot } from "react-dom/client";
import { createTheme, MantineProvider } from "@mantine/core";
import { App } from "./App";

const theme = createTheme({
  primaryColor: "blue",
  fontFamily:
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
});

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <MantineProvider theme={theme} forceColorScheme="dark">
        <App />
      </MantineProvider>
    </React.StrictMode>,
  );
}
