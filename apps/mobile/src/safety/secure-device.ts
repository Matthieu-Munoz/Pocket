// This phone's window, shared by the app lock and the page of the 12 words.
import { setSecureWindow } from "../../modules/pocket-secure";
import { createSecureWindow } from "./secure-window";

export const secureWindow = createSecureWindow(setSecureWindow);
