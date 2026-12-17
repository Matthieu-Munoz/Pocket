// Both operations require a live relay. Load their upload and resealing
// code only when rotating or moving a copy to a new key.
export { moveToNewKey, rotateKey } from "@pocket/shared";
