// app/providers/AppProviders.tsx
import type { PropsWithChildren } from "react";
import { BrowserRouter } from "react-router";
import { QueryProvider } from "./QueryProvider";

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <BrowserRouter>
      <QueryProvider>{children}</QueryProvider>
    </BrowserRouter>
  );
}