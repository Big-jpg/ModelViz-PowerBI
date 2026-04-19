// server/routers.ts
import { COOKIE_NAME } from "@shared/const";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import {
  listRepos,
  listBranches,
  getTree,
  getFileContent,
  pushChanges,
  validateConnection,
} from "./azureDevOps";

const adoRouter = router({
  /** Validate the PAT connection */
  validate: publicProcedure.query(async () => {
    return validateConnection();
  }),

  /** List all repos in the project */
  repos: publicProcedure
    .input(z.object({ project: z.string().optional() }).optional())
    .query(async ({ input }) => {
      return listRepos(input?.project);
    }),

  /** List branches for a given repo */
  branches: publicProcedure
    .input(
      z.object({
        project: z.string(),
        repoId: z.string(),
      })
    )
    .query(async ({ input }) => {
      return listBranches(input.project, input.repoId);
    }),

  /** Get the full file tree for a repo/branch */
  tree: publicProcedure
    .input(
      z.object({
        project: z.string(),
        repoId: z.string(),
        branch: z.string(),
        scopePath: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      return getTree(input.project, input.repoId, input.branch, input.scopePath);
    }),

  /** Get a single file's content */
  fileContent: publicProcedure
    .input(
      z.object({
        project: z.string(),
        repoId: z.string(),
        branch: z.string(),
        path: z.string(),
      })
    )
    .query(async ({ input }) => {
      const content = await getFileContent(
        input.project,
        input.repoId,
        input.branch,
        input.path
      );
      return { path: input.path, content };
    }),

  /** Push batch changes to a branch */
  push: publicProcedure
    .input(
      z.object({
        project: z.string(),
        repoId: z.string(),
        branch: z.string(),
        commitMessage: z.string().min(1),
        changes: z.array(
          z.object({
            path: z.string(),
            content: z.string(),
            changeType: z.enum(["edit", "add"]),
          })
        ),
      })
    )
    .mutation(async ({ input }) => {
      return pushChanges(
        input.project,
        input.repoId,
        input.branch,
        input.changes,
        input.commitMessage
      );
    }),
});

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  ado: adoRouter,
});

export type AppRouter = typeof appRouter;
