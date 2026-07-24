import { NextResponse } from "next/server";
import { isAuthorizedWorkerRequest } from "@/lib/gsc/worker-auth";
import { runWorkerInvocation } from "@/lib/gsc/worker-service";
import { logServerError } from "@/lib/security/logger";

export const maxDuration = 60;

async function handleWorkerRequest(request: Request) {
  if (!isAuthorizedWorkerRequest(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await runWorkerInvocation());
  } catch (error) {
    logServerError("gsc_worker_invocation_failed", error);
    return NextResponse.json({ error: "worker_failed" }, { status: 500 });
  }
}

export const GET = handleWorkerRequest;
export const POST = handleWorkerRequest;
