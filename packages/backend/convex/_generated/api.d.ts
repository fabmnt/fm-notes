/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as elements from "../elements.js";
import type * as files from "../files.js";
import type * as lib_elements from "../lib/elements.js";
import type * as lib_unfurl from "../lib/unfurl.js";
import type * as links from "../links.js";
import type * as migrations from "../migrations.js";
import type * as notes from "../notes.js";
import type * as tags from "../tags.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  elements: typeof elements;
  files: typeof files;
  "lib/elements": typeof lib_elements;
  "lib/unfurl": typeof lib_unfurl;
  links: typeof links;
  migrations: typeof migrations;
  notes: typeof notes;
  tags: typeof tags;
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

export declare const components: {};
