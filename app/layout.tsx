import type { ReactNode } from "react";
import "@fontsource-variable/inter/index.css";
import "./globals.css";
import "./workspace.css";
import "./reporting.css";
import "./studio.css";
import "./templates.css";
import "./review.css";
import "./library.css";
export const metadata = {
  title: "Kira · Security reports",
  description: "Private security reporting workspace",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
