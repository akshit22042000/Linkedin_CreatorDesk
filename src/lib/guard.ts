import { notFound } from "next/navigation";
import { AuthzError, UserError } from "@/server/authz";

/** For pages: turn authorisation / missing-record errors into a 404 (never leak existence). */
export async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try { return await p; } catch (e) { if (e instanceof AuthzError || e instanceof UserError) notFound(); throw e; }
}
