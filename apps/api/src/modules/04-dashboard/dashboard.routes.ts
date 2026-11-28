import { Router, type Request, type Response, type NextFunction } from "express";
import { IdentityResolver } from "../../core/identity.resolver";
import { DashboardService } from "./dashboard.service";

export function createDashboardRoutes(): Router {
  const router = Router();

  /**
   * GET /api/dashboard & GET /api/v1/dashboard
   * Retrieves role-tailored dashboard metrics and resources scoped to the caller's active university.
   */
  router.get(
    "/",
    IdentityResolver.authMiddleware(),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const principal = (req as any).principal;
        if (principal.isExternalParticipant) {
          res.status(403).json({ error: { code: "FORBIDDEN", message: "External participants can use public events and personal registration pages." } });
          return;
        }
        const requestedRole = typeof req.query.role === "string" ? req.query.role : undefined;

        const data = await DashboardService.getDashboardData(principal, requestedRole);

        res.status(200).json({
          status: "ok",
          data,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export const dashboardRoutes = createDashboardRoutes();
export const dashboardRouter = dashboardRoutes;
export default dashboardRoutes;
