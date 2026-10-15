import { dispatch } from "@/server/router";

// The only API route: every /api/… request goes to its handler in
// src/server/routes/api/, so the whole server is one bundle (see router.ts).

export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;
export const HEAD = dispatch;
export const OPTIONS = dispatch;
