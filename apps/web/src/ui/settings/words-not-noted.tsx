"use client";
import { Button } from "@/ui/system/button";
import { ACCOUNT_COPY as C } from "./account-copy";

/** In a dialog that deletes this browser's copy: the words made here go too, and nobody noted them. */
export function WordsNotNoted({ onShow }: { onShow?: () => void }) {
  return (
    <>
      <p className="mt-2">{C.wordsNotNoted}</p>
      {onShow ? (
        <div className="mt-3">
          <Button variant="secondary" onClick={onShow}>
            {C.showWords}
          </Button>
        </div>
      ) : null}
    </>
  );
}
