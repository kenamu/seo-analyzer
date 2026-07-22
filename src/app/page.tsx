import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between px-6 py-4">
        <span className="text-lg font-semibold tracking-tight">SEO Analyzer</span>
        <nav className="flex items-center gap-2">
          <Link href="/login" className={buttonVariants({ variant: "ghost" })}>
            Log in
          </Link>
          <Link href="/signup" className={buttonVariants()}>
            Sign up
          </Link>
        </nav>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Understand your site&apos;s search performance
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground text-balance">
          Connect Google Search Console in minutes and get a single, clear view of how your site
          shows up in Google search.
        </p>
        <div className="mt-8 flex gap-3">
          <Link href="/signup" className={buttonVariants({ size: "lg" })}>
            Get started
          </Link>
          <Link href="/login" className={buttonVariants({ size: "lg", variant: "outline" })}>
            Log in
          </Link>
        </div>
      </main>

      <footer className="px-6 py-4 text-center text-sm text-muted-foreground">
        &copy; {new Date().getFullYear()} SEO Analyzer
      </footer>
    </div>
  );
}
