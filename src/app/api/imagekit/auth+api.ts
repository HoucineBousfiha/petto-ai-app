import { withAuth, jsonResponse } from "@/server/http";
import { getAuthParams } from "@/server/imagekit";

export const GET = withAuth(async () => {
  const params = getAuthParams();
  return jsonResponse(params);
});
