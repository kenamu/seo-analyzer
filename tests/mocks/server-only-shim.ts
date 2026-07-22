// Vitest has no concept of Next.js's "react-server" export condition, which
// is what makes `import "server-only"` a no-op inside actual Server
// Components. Outside that bundler-level condition the real package always
// throws, so tests alias it to this empty module instead (see
// vitest.config.ts resolve.alias).
export {};
