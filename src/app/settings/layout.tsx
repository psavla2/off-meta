import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Settings",
  description:
    "Customize Off-Meta display and accessibility preferences: No Animation Mode, Low Power Mode, Color Blind Mode, and sound effects.",
  alternates: { canonical: "/settings" },
};

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
