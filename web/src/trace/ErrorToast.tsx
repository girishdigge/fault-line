// A toast for error-class states (design §8: "Toast + panel"). Shown once per investigation id.
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { bannerFor } from "../panels/Banners";
export function ErrorToast({ id, runState }: { id: string | null; runState: string | null }) {
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!id || !runState?.startsWith("ERROR_")) return;
    const key = `${id}:${runState}`;
    if (shown.current === key) return;
    shown.current = key;
    const b = bannerFor(runState);
    if (b) toast.error(b.title, { description: "Guided investigations are still available." });
  }, [id, runState]);
  return null;
}
