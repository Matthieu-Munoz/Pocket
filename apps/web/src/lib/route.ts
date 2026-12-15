// Next's route hooks as the App Router answers them. `pages/` holds the
// static 500 page (pages/500.tsx), so Next types them as null too, for a
// component of the Pages Router: none here reads them there.
import {
  type ReadonlyURLSearchParams,
  usePathname as useNextPathname,
  useSearchParams as useNextSearchParams,
  useSelectedLayoutSegments as useNextSelectedLayoutSegments,
} from "next/navigation";

export const usePathname = () => useNextPathname() as string;

export const useSearchParams = () =>
  useNextSearchParams() as ReadonlyURLSearchParams;

export const useSelectedLayoutSegments = () =>
  useNextSelectedLayoutSegments() as string[];
