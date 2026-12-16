import fs from "node:fs";
import path from "node:path";
import express, { NextFunction, Request, Response } from "express";
import { env } from "../config/env";

/**
 * Serves the plain-HTML frontend from the same origin as the API.
 *
 * Why same-origin: the session cookie is `SameSite=Lax`, so it is only sent
 * back when the browser navigates to the exact origin that set it. Hosting the
 * site on one domain and the API on another would silently break sign-in, so
 * the Express app doubles as the web server (one Render service, one URL).
 *
 * The file list is an allow-list, never a blanket "serve the repo":
 *   - the four authenticated consoles + /assets
 *   - root-level pages and icons (single path segment, known extensions)
 *   - everything else (backend/, .env, .git, docs/, scripts/) is unreachable.
 */

/** Directories of the SPA-ish consoles and static assets, relative to the repo root. */
const APP_DIRS = ["assets", "shop", "customer", "attendant", "admin"];

/** Root-level files we serve: pages plus icons/manifests. No sub-paths. */
const ROOT_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(html?|svg|ico|png|webmanifest|txt|xml)$/i;

/** Finds the repository root (the folder that holds index.html and assets/). */
function findWebRoot(): string | null {
  let dir = path.resolve(__dirname, "../.."); // backend/src -> backend -> repo (same from backend/dist)
  for (let i = 0; i < 4; i++) {
    if (fs.existsSync(path.join(dir, "index.html")) && fs.existsSync(path.join(dir, "assets"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

const staticOptions = {
  index: false,
  fallthrough: true,
  dotfiles: "deny" as const,
  setHeaders(res: express.Response, filePath: string) {
    res.setHeader("Cache-Control", cacheControl(filePath));
  }
};

/**
 * How long the browser may reuse a response before asking again.
 *
 * Assets (css/js/img) are what made moving between pages slow: a console page
 * needs ~22 of them, and `max-age=0` turned every navigation into 22
 * serialised 304 round trips - measured at 600-900ms of pure revalidation on
 * localhost. `stale-while-revalidate` closes that gap: the cached copy is used
 * with no round trip at all and refreshed in the background, so an edit still
 * lands within a page view of being made.
 *
 * HTML is treated more strictly, because a deploy has to show up: development
 * always revalidates it, and production only reuses a copy fetched in the last
 * 15s - the one page-loader.js's hover prefetch just warmed - while it
 * revalidates in the background.
 */
function cacheControl(filePath: string): string {
  if (/\.html?$/i.test(filePath)) {
    /* Pages: a deploy must show up on the next navigation, so they are never
       reused blindly. In production a copy fetched in the last 15s - the one
       page-loader.js' hover prefetch just warmed - may be used while it
       revalidates in the background, which takes a whole round trip off every
       click. Development keeps strict revalidation so an edited page always
       appears on the first refresh. */
    return env.isProd ? "public, max-age=0, stale-while-revalidate=15" : "no-cache";
  }
  return env.isProd
    ? "public, max-age=3600, stale-while-revalidate=604800"
    : "public, max-age=0, stale-while-revalidate=3600";
}

/**
 * Returns the router that serves the frontend, or null when the repo layout is
 * not present (e.g. a backend-only checkout) - the API then behaves exactly as
 * before. Mount it AFTER the /api/v1 routers and BEFORE notFoundHandler.
 */
export function staticFrontend(): express.Router | null {
  const webRoot = findWebRoot();
  if (!webRoot) return null;

  const router = express.Router();

  // Consoles and assets: one static mount per public directory.
  for (const dir of APP_DIRS) {
    router.use(`/${dir}`, express.static(path.join(webRoot, dir), staticOptions));
  }

  // Root-level pages/icons: exactly one path segment, allow-listed extension.
  router.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path.startsWith("/api/")) return next(); // unknown API routes -> JSON 404

    let rel: string;
    try {
      rel = decodeURIComponent(req.path).replace(/^\/+/, "");
    } catch {
      return next(); // malformed percent-encoding
    }
    if (rel.includes("/")) return next();
    // "" means the site root -> index.html; anything else must look like a
    // root-level page/icon before we touch the disk.
    if (rel && (!/^[A-Za-z0-9]/.test(rel) || !ROOT_FILE.test(rel))) return next();

    const file = path.join(webRoot, rel || "index.html");
    res.sendFile(file, { headers: { "Cache-Control": cacheControl(file) } }, (err) => {
      if (err) next(); // missing file -> fall through to the 404 below
    });
  });

  // Browser navigations to a missing page get the designed 404, not JSON.
  router.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path.startsWith("/api/")) return next();
    if (!req.accepts("html")) return next();
    res.status(404).sendFile(path.join(webRoot, "404.html"), (err) => {
      if (err) next();
    });
  });

  return router;
}
