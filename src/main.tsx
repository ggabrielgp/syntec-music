import React from "react";
import ReactDOM from "react-dom/client";
import "./styles/t8.css";
import "./styles/songStudio.css";
import App from "./App";
import { AppSettingsProvider } from "./settings/appSettings";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppSettingsProvider>
      <App />
    </AppSettingsProvider>
  </React.StrictMode>
);
