/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as claude from "../claude.js";
import type * as crons from "../crons.js";
import type * as haggles from "../haggles.js";
import type * as holds from "../holds.js";
import type * as http from "../http.js";
import type * as keys from "../keys.js";
import type * as limits from "../limits.js";
import type * as pay from "../pay.js";
import type * as stalls from "../stalls.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  claude: typeof claude;
  crons: typeof crons;
  haggles: typeof haggles;
  holds: typeof holds;
  http: typeof http;
  keys: typeof keys;
  limits: typeof limits;
  pay: typeof pay;
  stalls: typeof stalls;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
