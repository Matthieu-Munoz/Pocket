"use client";
import { useSelectedLayoutSegments } from "@/lib/route";

/**
 * The page on screen, not the URL: Add opened over a page (`@modal/(.)add`,
 * or from this browser's own copy) makes the URL `/add`, and the page stays
 * under it as it is, its dock and its selected tab too.
 */
export const usePagePath = () => `/${useSelectedLayoutSegments().join("/")}`;
