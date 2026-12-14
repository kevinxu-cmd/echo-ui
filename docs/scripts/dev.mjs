// `npm run dev`: the component generator in watch mode, the preview harness's
// dev server, and VitePress, as one command. Ctrl-C stops all three, and so
// does any one of them exiting: a half-running dev loop only misleads.
import { spawn } from "node:child_process";

const READY = "components: watching for changes";
const children = [];
let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  process.exit(code);
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

function start(command, args, options = {}) {
  const child = spawn(command, args, { stdio: "inherit", ...options });
  children.push(child);
  // A child killed by a signal reports a null code; that is still a failure.
  child.on("exit", (code) => stop(code ?? 1));
  return child;
}

// VitePress starts only after the generator's first pass, so every page exists.
// If the generator exits first, the exit handler above stops with its code.
const generator = start("node", ["scripts/gen-components.mjs", "--watch"], { stdio: ["ignore", "pipe", "inherit"] });
let started = false;
let partial = "";
generator.stdout.on("data", (chunk) => {
  process.stdout.write(chunk);
  if (started) return;
  // Match whole lines: a chunk boundary can split the ready line in two.
  const lines = (partial + chunk).split("\n");
  partial = lines.pop();
  if (!lines.some((line) => line.includes(READY))) return;
  started = true;
  // Only VitePress reads the terminal (its keyboard shortcuts).
  start("npm", ["--prefix", "..", "run", "embed:dev"], { stdio: ["ignore", "inherit", "inherit"] });
  start("npx", ["vitepress", "dev", "--port", "5173"]);
});
