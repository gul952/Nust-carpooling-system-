import { AppHeader } from "@/components/AppHeader";

// Signed-in area. Each page checks the session itself (behind Suspense); the header is static.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <AppHeader />
      {children}
    </>
  );
}
