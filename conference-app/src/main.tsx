import "@fontsource-variable/heebo";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { demoStore } from "./lib/demoStore";
import { supabaseStore } from "./lib/supabaseStore";
import "./styles.css";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;
const store = url && key ? supabaseStore(url, key) : demoStore();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App store={store} />
  </StrictMode>,
);
