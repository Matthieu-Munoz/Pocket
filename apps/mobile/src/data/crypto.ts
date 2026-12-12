// Hermes has no Web Crypto, and `newId()` (@pocket/shared) and every crypto
// call need one: the root layout imports this module first, which installs
// react-native-quick-crypto's global (local-first Task C3, replacing the
// earlier expo-crypto `getRandomValues` shim) before anything else runs.
import "@/crypto/provider";
