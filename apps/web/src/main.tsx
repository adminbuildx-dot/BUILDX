import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { ContentProvider } from "./lib/content-store";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <ContentProvider>
    <App />
  </ContentProvider>,
);
