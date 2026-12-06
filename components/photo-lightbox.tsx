"use client";
import { useMaskDismiss } from "@/components/snack";

/** Fullscreen photo viewer. Admin passes onDelete (削除); buyer omits → view-only. */
export function PhotoLightbox({
  src, onClose, onDelete, deleteDisabled,
}: { src: string; onClose: () => void; onDelete?: () => void; deleteDisabled?: boolean }) {
  const mask = useMaskDismiss(onClose);
  return (
    <div className={`mask lb${onDelete ? "" : " ro"}`} role="dialog" aria-modal="true" aria-label="写真"
      {...mask}>
      <img src={src} alt="" />
      {onDelete ? (
        <button type="button" className="cta soft" disabled={deleteDisabled}
          onClick={onDelete}>削除</button>
      ) : null}
    </div>
  );
}
