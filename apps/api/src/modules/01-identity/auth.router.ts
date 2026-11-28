import { authRoutes, createAuthRoutes } from "./auth.routes";

export * from "./auth.routes";
export const authRouter = authRoutes;
export const createAuthRouter = createAuthRoutes;
export default authRoutes;
