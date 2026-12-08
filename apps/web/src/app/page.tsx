export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-4xl font-semibold tracking-tight">Pocket</h1>
      <p className="text-foreground/60">Ton budget, rien de plus.</p>
      <a
        href="/api/health"
        className="rounded-full border border-foreground/15 px-4 py-2 text-sm hover:bg-foreground/5"
      >
        État de l’API
      </a>
    </main>
  );
}
