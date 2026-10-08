import { APP_NAME } from "@/config/app";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-brand text-4xl font-bold tracking-tight">{APP_NAME}</h1>
      <p className="text-muted text-lg">Find students travelling your way.</p>
      <p className="rounded-card border-border bg-surface text-muted border px-4 py-2 text-sm">
        Under construction. Foundation is live.
      </p>
    </main>
  );
}
