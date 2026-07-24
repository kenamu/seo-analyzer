import { rm } from "node:fs/promises";
import path from "node:path";

export default async function globalTeardown() {
  const directory = path.resolve(process.cwd(), ".next-e2e");
  const repositoryRoot = path.resolve(process.cwd());
  if (path.dirname(directory) !== repositoryRoot || path.basename(directory) !== ".next-e2e") {
    throw new Error("Refusing to remove an unexpected E2E build directory.");
  }
  // Playwright stops the managed web server concurrently with global teardown.
  // Retry the narrowly validated directory while the final dev log handle is
  // closing; a later run's setup also removes any directory left behind.
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      await rm(directory, { recursive: true, force: true, maxRetries: 2, retryDelay: 50 });
      return;
    } catch (error) {
      if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOTEMPTY") throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}
