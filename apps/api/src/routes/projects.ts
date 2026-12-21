// @yuika/api, routes project (P1-PRJ-*) + files/tasks/tree/roster/delegations/uploads.
import type { FastifyInstance } from "fastify";
import type { YuiRuntime } from "@yuika/core";
import { safeProjectPath } from "@yuika/core/project/files";
import fs from "node:fs";
import path from "node:path";
import { CreateProjectRequest, CreateTaskRequest, DelegationJob, lintTaskList, SaveRosterRequest, UpdateProjectRequest, UpdateTaskRequest } from "@yuika/contracts";


export function registerProjectRoutes(app: FastifyInstance, getRt: () => YuiRuntime): void {
  app.get("/api/projects", async () => ({ projects: getRt().listProjects() }));

  app.post("/api/projects", async (req, reply) => {
    const body = CreateProjectRequest.parse(req.body);
    const project = getRt().createProject(body.name, body.description);
    return reply.code(201).send({ project });
  });

  app.get("/api/projects/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const project = getRt().getProject(id);
    if (!project) return reply.code(404).send({ error: "project tidak ditemukan" });
    return { project };
  });

  app.patch("/api/projects/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = UpdateProjectRequest.parse(req.body);
    const project = getRt().updateProject(id, body);
    if (!project) return reply.code(404).send({ error: "project tidak ditemukan" });
    return { project };
  });

 /** DELETE, hapus project + SEMUA artefak terkait .
   *  DIPERTAHANKAN: skill persona (milik persona) & usage ledger (akuntansi jujur). */
  app.delete("/api/projects/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      return await getRt().deleteProject(id);
    } catch (e) {
      return reply.code(404).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  /** DELETE /api/projects/:id/files (D199): hapus SATU file dari tab Files
   *  (UI button). Body { path }. Semantik identik tool delete_file (D198):
   *  isi teks lama di-snapshot ke revisi (restore via GET ?revisions=1,
   *  restored:true), biner tanpa snapshot (restored:false — jujur), direktori
   *  kosong pasca-hapus ikut terbuang. Konfirmasi ada di UI; auth gerbang
   *  sama seperti semua route project. 404 bila file hilang, 400 path tidak
   *  valid. */
  app.delete("/api/projects/:id/files", async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { path?: unknown };
    if (typeof body.path !== "string" || !body.path.trim()) {
      return reply.code(400).send({ error: "path is required" });
    }
    try {
      return getRt().deleteProjectFile(id, body.path.trim());
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const code = /not found|tidak ditemukan|ENOENT/.test(msg) ? 404 : 400;
      return reply.code(code).send({ error: msg });
    }
  });

  /** GET /api/projects/:id/delegations → semua edge delegasi lintas sesi
   *  (graf nyata: parent→child, termasuk delegasi cucu) + jobs persist. */
  app.get("/api/projects/:id/delegations", async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const rt = getRt();
      return { delegations: rt.getProjectDelegations(id), jobs: DelegationJob.array().parse(rt.delegationJobs(id)) };
    } catch (e) {
      return reply.code(400).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  /** GET /api/projects/:id/files → tree. ?path=… (+&rev=N | &revisions=1). */
  app.get("/api/projects/:id/files", async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const sp = req.query as Record<string, string | undefined>;
      const p = sp.path;
      if (p) {
        if (sp.revisions) return { revisions: getRt().listFileRevisions(id, p) };
        if (sp.rev) return { content: getRt().readFileRevision(id, p, Number(sp.rev)) };
        return getRt().readProjectFile(id, p);
      }
      // D125: flag truncated (batas 2000 entri) agar pemotongan tree
      // terlihat di UI, tidak senyap seperti batas lama (600).
      const r = getRt().listProjectFilesEx(id);
      return { tree: r.tree, truncated: r.truncated, entries: r.entries };
    } catch (e) {
      return reply.code(400).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });

  /** GET /api/projects/:id/artifact (D122): download artefact.
   * Tanpa ?path → .zip seluruh project; ?path=… → file tunggal mentah
   * (attachment, TANPA cap 256KB baca UI; anti path-traversal via
   * safeProjectPath, cap 100 MB). */
  app.get("/api/projects/:id/artifact", async (req, reply) => {
    const { id } = req.params as { id: string };
    try {
      const sp = req.query as Record<string, string | undefined>;
      const p = sp.path;
      if (!p) {
        const { filename, data } = getRt().buildProjectArtifactZip(id);
        reply.header("content-type", "application/zip");
        reply.header("content-disposition", `attachment; filename="${filename}"`);
        return reply.send(data);
      }
      const rt = getRt();
      if (!rt.getProject(id)) return reply.code(404).send({ error: "project tidak ditemukan" });
      const abs = safeProjectPath(rt.projectWorkspacePath(id), p);
      const st = await fs.promises.stat(abs);
      if (!st.isFile() || st.size > 100 * 1024 * 1024) {
        return reply.code(400).send({ error: "bukan file atau terlalu besar (>100 MB)" });
      }
      reply.header("content-type", "application/octet-stream");
      reply.header("content-disposition", `attachment; filename="${encodeURIComponent(path.basename(p))}"`);
      return reply.send(fs.createReadStream(abs));
    } catch (e) {
      return reply.code(400).send({ error: e instanceof Error ? e.message : String(e) });
    }
  });

 /** GET /:id/roster, roster dari project.yaml + readiness skill . */
  app.get("/api/projects/:id/roster", async (req, reply) => {
    const { id } = req.params as { id: string };
    const rt = getRt();
    if (!rt.getProject(id)) return reply.code(404).send({ error: "project tidak ditemukan" });
    return { roster: rt.getProjectRoster(id), readiness: rt.getRosterReadiness(id) };
  });

  app.put("/api/projects/:id/roster", async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = SaveRosterRequest.parse(req.body);
    try {
      return { roster: getRt().saveProjectRoster(id, body.roster) };
    } catch (e) {
      return reply.code(400).send({ error: e instanceof Error ? e.message : String(e) }); // unknown persona / project hilang
    }
  });

  app.get("/api/projects/:id/tasks", async (req, reply) => {
    const { id } = req.params as { id: string };
    const rt = getRt();
    if (!rt.getProject(id)) return reply.code(404).send({ error: "project tidak ditemukan" });
    return { tasks: rt.listProjectTasks(id) };
  });

 /** dashboard progres terukur, burndown task, RACI fase +
   *  metrik live, health (blocker/revisi/hold), ringkasan iterasi run. */
  app.get("/api/projects/:id/dashboard", async (req, reply) => {
    const { id } = req.params as { id: string };
    const rt = getRt();
    if (!rt.getProject(id)) return reply.code(404).send({ error: "project tidak ditemukan" });
    const dashboard = rt.getProjectDashboard(id);
    if (!dashboard) return reply.code(404).send({ error: "project tidak ditemukan" });
    return { dashboard };
  });

  app.post("/api/projects/:id/tasks", async (req, reply) => {
    const { id } = req.params as { id: string };
    const rt = getRt();
    if (!rt.getProject(id)) return reply.code(404).send({ error: "project tidak ditemukan" });
    const body = CreateTaskRequest.parse(req.body);
    const task = rt.createProjectTask(id, body.title, body.assignee ?? null, body.parentId ?? null, {
      description: body.description ?? null,
      acceptance: body.acceptance,
      dependsOn: body.dependsOn,
      estimate: body.estimate ?? null,
      phase: body.phase ?? null,
    });
    return reply.code(201).send({ task });
  });

 /** validator task list, DAG + coverage fase + kelengkapan detail. */
  app.get("/api/projects/:id/tasks/validate", async (req, reply) => {
    const { id } = req.params as { id: string };
    const rt = getRt();
    if (!rt.getProject(id)) return reply.code(404).send({ error: "project tidak ditemukan" });
    return lintTaskList(rt.listProjectTasks(id));
  });

  app.patch("/api/projects/:id/tasks/:taskId", async (req, reply) => {
    const { id, taskId } = req.params as { id: string; taskId: string };
    const body = UpdateTaskRequest.parse(req.body);
    // scope check: task harus milik project ini
    const existing = getRt().listProjectTasks(id).find((t) => t.id === taskId);
    if (!existing) return reply.code(404).send({ error: "task tidak ditemukan di project ini" });
    return { task: getRt().updateProjectTask(taskId, body) };
  });

 /** GET /:id/tree, TaskTree : pohon utuh dari replay
   *  event project (append-only). Refresh = fold ulang, tanpa state kedua. */
  app.get("/api/projects/:id/tree", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!getRt().getProject(id)) return reply.code(404).send({ error: "project tidak ditemukan" });
    return { nodes: getRt().getTaskTree(id) };
  });
}
