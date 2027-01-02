import { KeyboardHints } from "@/components/ui/keyboard-hints";
import type { ReactNode } from "react";
import "@fontsource-variable/inter/index.css";
import "./globals.css";
import "./workspace.css";
import "./reporting.css";
import "./studio.css";
import "./templates.css";
import "./review.css";
import "./library.css";
import "./polish.css";
import "./account.css";
export const metadata = {
  title: "Kira · Security reports",
  description: "Private security reporting workspace",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <KeyboardHints />
      </body>
    </html>
  );
}
