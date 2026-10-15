export function GET() {
  console.log("[health] Health check hit");
  return Response.json({ ok: true, timestamp: Date.now() });
}
