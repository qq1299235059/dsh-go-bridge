import React from "react";
import { createRoot } from "react-dom/client";
import { BridgePanel } from "./BridgePanel.js";

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(<BridgePanel layout="studio" />);
}
