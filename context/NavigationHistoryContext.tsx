/**
 * NavigationHistoryContext
 *
 * Tracks the exact route history stack (including query parameters) and the
 * currently active bottom tab across all main screens and internal sub-screens.
 *
 * Why this is critical:
 * 1. All sub-screens live inside a flat `<Tabs>` navigator (`href: null`),
 *    where Expo Router's default `router.back()` often resets to `/(tabs)/for-you`.
 * 2. Automatic route tracking ensures that even when a screen calls `router.push(...)`
 *    without manually calling `history.push(...)`, the previous route (and its query
 *    params) is preserved on the history stack.
 * 3. `activeTab` keeps the parent feature's bottom tab highlighted in white (`#FFFFFF`)
 *    when the user navigates into internal screens (e.g. Wallet -> Transfer/Withdraw/Deposit,
 *    Booking -> Providers/Categories/History, Circle -> Circle Detail/Chat, Learn -> Course Viewer).
 */

import React, {
  createContext,
  useContext,
  useRef,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import { type Router, usePathname, useGlobalSearchParams } from "expo-router";

export type TabRouteName =
  | "for-you"
  | "learn"
  | "circle"
  | "wallet"
  | "booking/index";

// ─── Helpers ───────────────────────────────────────────────────────────────────

const IGNORED_AUTH_ROUTES = new Set([
  "/",
  "/index",
  "/SignIn",
  "/SplashScreen",
  "/onboarding",
]);

/**
 * Strips group prefixes like `/(tabs)` or `/(screens)` and trailing `/index`
 * so `/wallet`, `/(tabs)/wallet`, and `/(tabs)/wallet/index` normalize identically.
 */
export function normalizePathIdentity(rawRoute: string): string {
  if (!rawRoute) return "/for-you";
  const [rawPath] = rawRoute.split("?");
  let cleaned = rawPath
    .replace(/^\/?\(tabs\)/, "")
    .replace(/^\/?\(screens\)/, "");
  if (!cleaned.startsWith("/")) {
    cleaned = "/" + cleaned;
  }
  if (cleaned.length > 1 && cleaned.endsWith("/index")) {
    cleaned = cleaned.slice(0, -6) || "/";
  }
  if (cleaned.length > 1 && cleaned.endsWith("/")) {
    cleaned = cleaned.slice(0, -1);
  }
  return cleaned || "/";
}

function buildFullHref(
  pathname: string,
  params: Record<string, string | string[] | undefined>
): string {
  const entries: [string, string][] = [];
  for (const key of Object.keys(params).sort()) {
    // Ignore internal expo-router params
    if (key === "screen" || key === "params" || key === "id" && pathname.includes(String(params[key]))) {
      continue;
    }
    const val = params[key];
    if (typeof val === "string" && val.length > 0) {
      entries.push([key, val]);
    } else if (Array.isArray(val) && val.length > 0 && typeof val[0] === "string") {
      entries.push([key, val[0]]);
    }
  }
  if (entries.length === 0) return pathname;
  const qs = entries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
  return `${pathname}?${qs}`;
}

/**
 * Maps a normalized pathname to its owning bottom tab, or `null` if the screen
 * is a shared cross-tab utility (e.g. Profile, Notifications, Article Viewer)
 * that should preserve whichever tab the user was on previously.
 */
export function resolveTabForPath(pathname: string): TabRouteName | null {
  const norm = normalizePathIdentity(pathname);

  // Wallet & Wallet internal screens
  if (
    norm === "/wallet" ||
    norm === "/deposit" ||
    norm === "/bank-transfer" ||
    norm === "/transfer" ||
    norm === "/withdraw" ||
    norm.startsWith("/auth/ManageBankAccounts")
  ) {
    return "wallet";
  }

  // Booking & Booking internal screens
  if (norm === "/booking" || norm.startsWith("/booking/")) {
    return "booking/index";
  }

  // Circle & Circle internal screens
  if (
    norm === "/circle" ||
    norm === "/create-circle" ||
    norm.startsWith("/circle-")
  ) {
    return "circle";
  }

  // Learn & Course internal screens
  if (
    norm === "/learn" ||
    norm === "/create-course" ||
    norm === "/edit-course" ||
    norm.startsWith("/course-")
  ) {
    return "learn";
  }

  // For You / Home / Pulse
  if (norm === "/for-you" || norm === "/home" || norm === "/pulse") {
    return "for-you";
  }

  return null;
}

/**
 * Provides a sensible parent fallback route when the history stack is empty.
 */
export function getSmartFallbackForPath(pathname: string): string {
  const norm = normalizePathIdentity(pathname);

  if (
    norm === "/deposit" ||
    norm === "/bank-transfer" ||
    norm === "/transfer" ||
    norm === "/withdraw"
  ) {
    return "/(tabs)/wallet";
  }
  if (norm.startsWith("/auth/ManageBankAccounts")) {
    return "/(tabs)/withdraw";
  }
  if (norm.startsWith("/booking/")) {
    return "/(tabs)/booking";
  }
  if (norm === "/create-circle" || norm.startsWith("/circle-")) {
    return "/(tabs)/circle";
  }
  if (
    norm === "/create-course" ||
    norm === "/edit-course" ||
    norm.startsWith("/course-")
  ) {
    return "/(tabs)/learn";
  }
  return "/(tabs)/for-you";
}

// ─── Types ─────────────────────────────────────────────────────────────────────
interface NavigationHistoryContextValue {
  /** Push a route onto the back stack before navigating away from it. */
  push: (route: string) => void;

  /**
   * Navigate back to the most recent screen the user came from.
   * If the stack is empty, falls back to `fallback` (or the smart parent route).
   */
  goBack: (router: Router, fallback?: string) => void;

  /** Number of entries in the history stack. */
  stackDepth: number;

  /** Peek at the top of the stack without popping. */
  peek: () => string | undefined;

  /** Clear the entire history stack (call when switching root bottom tabs). */
  clear: () => void;

  /** Which bottom tab should be highlighted as active (`#FFFFFF`). */
  activeTab: TabRouteName;
}

// ─── Context ───────────────────────────────────────────────────────────────────
const NavigationHistoryContext = createContext<NavigationHistoryContextValue | null>(null);

// ─── Provider ──────────────────────────────────────────────────────────────────
export function NavigationHistoryProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const globalParams = useGlobalSearchParams();

  const stackRef = useRef<string[]>([]);
  const currentHrefRef = useRef<string>("");
  const isGoingBackRef = useRef<boolean>(false);

  const [stackDepth, setStackDepth] = useState(0);
  const [activeTab, setActiveTab] = useState<TabRouteName>("for-you");

  // Automatically track route changes and update activeTab
  useEffect(() => {
    if (!pathname) return;
    const normCurrent = normalizePathIdentity(pathname);

    // Update activeTab if this route belongs to a specific feature tab
    const mappedTab = resolveTabForPath(normCurrent);
    if (mappedTab) {
      setActiveTab((prev) => (prev === mappedTab ? prev : mappedTab));
    }

    // Ignore auth/splash screens in back stack
    if (IGNORED_AUTH_ROUTES.has(normCurrent)) {
      currentHrefRef.current = "";
      return;
    }

    const nextFullHref = buildFullHref(
      pathname,
      globalParams as Record<string, string | string[] | undefined>
    );
    const prevFullHref = currentHrefRef.current;

    if (!prevFullHref) {
      currentHrefRef.current = nextFullHref;
      return;
    }

    const normPrev = normalizePathIdentity(prevFullHref);

    // If only query params changed on the same screen, update currentHrefRef in place
    if (normPrev === normCurrent) {
      currentHrefRef.current = nextFullHref;
      return;
    }

    if (isGoingBackRef.current) {
      isGoingBackRef.current = false;
      currentHrefRef.current = nextFullHref;
      setStackDepth(stackRef.current.length);
      return;
    }

    // Navigating forward from `prevFullHref` to `nextFullHref`:
    // Ensure `prevFullHref` is at the top of the stack (upgrade bare path if manual push lacked query params)
    const topIdx = stackRef.current.length - 1;
    const topEntry = topIdx >= 0 ? stackRef.current[topIdx] : undefined;

    if (!topEntry || normalizePathIdentity(topEntry) !== normPrev) {
      stackRef.current.push(prevFullHref);
    } else if (prevFullHref.includes("?") && !topEntry.includes("?")) {
      stackRef.current[topIdx] = prevFullHref;
    }

    // Cap stack size to avoid unbounded memory growth
    if (stackRef.current.length > 50) {
      stackRef.current.shift();
    }

    currentHrefRef.current = nextFullHref;
    setStackDepth(stackRef.current.length);
  }, [pathname, globalParams]);

  const push = useCallback((route: string) => {
    if (!route) return;
    const normRoute = normalizePathIdentity(route);
    if (IGNORED_AUTH_ROUTES.has(normRoute)) return;

    // Prefer the live currentHrefRef (with query params) when pushing the current screen
    const currentHref = currentHrefRef.current;
    const effectiveRoute =
      currentHref &&
      normalizePathIdentity(currentHref) === normRoute &&
      !route.includes("?")
        ? currentHref
        : route;

    const topIdx = stackRef.current.length - 1;
    const topEntry = topIdx >= 0 ? stackRef.current[topIdx] : undefined;

    if (topEntry && normalizePathIdentity(topEntry) === normRoute) {
      if (effectiveRoute.includes("?") && !topEntry.includes("?")) {
        stackRef.current[topIdx] = effectiveRoute;
      }
      return;
    }

    stackRef.current.push(effectiveRoute);
    setStackDepth(stackRef.current.length);
  }, []);

  const goBack = useCallback(
    (router: Router, fallback?: string) => {
      const currentNorm = normalizePathIdentity(currentHrefRef.current || pathname || "");

      // Discard any top entries that point to the exact same screen we are already on
      while (
        stackRef.current.length > 0 &&
        normalizePathIdentity(stackRef.current[stackRef.current.length - 1]) === currentNorm
      ) {
        stackRef.current.pop();
      }

      if (stackRef.current.length > 0) {
        const previous = stackRef.current.pop()!;
        isGoingBackRef.current = true;
        setStackDepth(stackRef.current.length);
        router.push(previous as any);
        return;
      }

      const targetFallback = fallback || getSmartFallbackForPath(currentNorm);
      isGoingBackRef.current = true;
      setStackDepth(0);
      router.push(targetFallback as any);
    },
    [pathname]
  );

  const peek = useCallback((): string | undefined => {
    return stackRef.current[stackRef.current.length - 1];
  }, []);

  const clear = useCallback(() => {
    stackRef.current = [];
    setStackDepth(0);
  }, []);

  return (
    <NavigationHistoryContext.Provider
      value={{ push, goBack, stackDepth, peek, clear, activeTab }}
    >
      {children}
    </NavigationHistoryContext.Provider>
  );
}

// ─── Hook ──────────────────────────────────────────────────────────────────────
export function useNavigationHistory() {
  const ctx = useContext(NavigationHistoryContext);
  if (!ctx) {
    throw new Error("useNavigationHistory must be used within a NavigationHistoryProvider");
  }
  return ctx;
}
