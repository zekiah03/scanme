import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-8 p-6">
      <div>
        <div className="mb-3 text-4xl">🛡️</div>
        <h1 className="text-4xl font-extrabold tracking-tight">SafeRelay QR</h1>
        <p className="mt-3 text-xl text-slate-600">
          A privacy-first emergency relay for vulnerable people. When a stranger
          scans the tag, they can notify the guardian — without ever seeing any
          personal or medical information.
        </p>
        <p className="mt-4 inline-block rounded-full bg-brand/10 px-4 py-1 text-sm font-semibold text-brand">
          Relay, not Reveal
        </p>
      </div>

      <div className="card">
        <h2 className="mb-2 font-semibold">How it works</h2>
        <ol className="list-decimal space-y-1 pl-5 text-slate-700">
          <li>A guardian creates a private profile for the person they protect.</li>
          <li>The person carries a QR tag (wristband, card, sticker).</li>
          <li>A finder scans it and sees only a neutral support page.</li>
          <li>The finder notifies the guardian — optionally sharing location.</li>
          <li>The guardian decides what, if anything, to disclose.</li>
        </ol>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link href="/signup" className="btn-primary sm:w-auto sm:px-8">
          Create a guardian account
        </Link>
        <Link href="/login" className="btn-neutral sm:w-auto sm:px-8">
          Log in
        </Link>
      </div>

      <p className="text-sm text-slate-500">
        No personal or medical data is ever shown to a finder. Everything stays
        behind the guardian&rsquo;s approval.
      </p>
    </main>
  );
}
