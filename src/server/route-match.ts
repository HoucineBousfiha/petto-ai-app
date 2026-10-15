// How src/server/router.ts matches a request's path to a route, kept apart from
// the routes themselves so tests can check it without loading the server.

/** `/api/pets/[id]` → `^/api/pets/[^/]+?/?$`, as Expo Router matches it. */
export function pathPattern(path: string): RegExp {
  const source = path
    .split("/")
    .map((segment) => (/^\[[^\]]+\]$/.test(segment) ? "[^/]+?" : segment.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")))
    .join("/");
  return new RegExp(`^${source}(?:/)?$`);
}

/** The first of `routes` (in order) whose path matches `pathname`, or null. */
export function matchRoute<T extends { path: string }>(routes: readonly T[], pathname: string): T | null {
  return routes.find((route) => pathPattern(route.path).test(pathname)) ?? null;
}
