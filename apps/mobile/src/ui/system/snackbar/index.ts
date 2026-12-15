// The Android snackbar host (system-components § Snackbars): mount
// `SnackbarHost` once around the root navigator; screens call `useSnackbar()`.

export type { SnackbarAction, SnackbarRequest } from "./model";
export {
  type SnackbarApi,
  SnackbarHost,
  useSnackbar,
  useSnackbarHeight,
} from "./SnackbarHost";
