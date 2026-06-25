import { saveSnapshot } from "./storage.py";
import { renderSummary } from "./ui/report.js";

export function createApiRoutes(app, report) {
  app.get("/api/report", async () => report);

  app.post("/api/snapshots", async (request, reply) => {
    const body = request.body ?? {};
    if (!body.name) {
      reply.code(400);
      return { error: "name is required" };
    }

    const saved = await saveSnapshot(body.name, report);
    return { saved, summary: renderSummary(report) };
  });
}
