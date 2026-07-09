import Link from "next/link";

export default function Home() {
  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-surface border border-border rounded-sm shadow-sm p-10 text-center">
        <div className="text-xs font-semibold tracking-wide text-muted-strong mb-2">
          DECISION MATRIX
        </div>
        <h1 className="text-2xl font-semibold tracking-tight mb-2">
          Weighted group decisions, live.
        </h1>
        <p className="text-sm text-muted mb-8">
          Set up the criteria, let the room score it, reveal a weighted
          result everyone can see.
        </p>
        <div className="flex flex-col gap-3">
          <Link
            href="/login"
            className="h-11 rounded-lg bg-accent text-white text-sm font-semibold flex items-center justify-center hover:opacity-90"
          >
            I&apos;m facilitating
          </Link>
          <Link
            href="/join"
            className="h-11 rounded-lg border border-border text-sm font-semibold flex items-center justify-center hover:bg-background"
          >
            I have a join code
          </Link>
        </div>
      </div>
    </main>
  );
}
