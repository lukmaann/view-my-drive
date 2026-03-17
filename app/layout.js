import "./globals.css";

export const metadata = {
  title: "Git Drive Viewer",
  description: "Browse folders, images, and videos from a GitHub repository.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
