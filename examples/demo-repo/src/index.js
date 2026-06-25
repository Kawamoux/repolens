import Fastify from "fastify";
import { scanRepository } from "./scanner.js";
import { createApiRoutes } from "./routes.js";
import { renderSummary } from "./ui/report.js";

export async function main(options = {}) {
  const app = Fastify({ logger: true });
  const report = await scanRepository(options.root ?? ".");

  createApiRoutes(app, report);

  app.get("/", async () => {
    return renderSummary(report);
  });

  if (options.listen !== false) {
    await app.listen({ port: options.port ?? 3000 });
  }

  return app;
}

if (process.argv[1]?.endsWith("index.js")) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
