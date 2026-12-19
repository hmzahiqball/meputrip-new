import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

const DISCARD_MESSAGE = "Ada perubahan yang belum disimpan. Buang perubahan?";

/**
 * CMS-wide form helpers that work through DOM events, so every tab gets them
 * without per-tab code:
 * - a form becomes "dirty" when the user types in it;
 * - Ctrl/Cmd+S submits the focused form (or the first dirty one);
 * - clicking a list item, a tab, or anything marked `data-discards-form`
 *   asks before throwing away unsaved input, and so does closing the page;
 * - `markSaved()` (called from the tabs' onSaved) clears the form that was
 *   submitted last.
 */
export function useFormGuard(
  rootRef: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  const dirtyForms = useRef(new Set<HTMLFormElement>());
  const submitted = useRef<HTMLFormElement | null>(null);
  const [dirty, setDirty] = useState(false);

  const sync = useCallback(() => {
    for (const form of dirtyForms.current)
      if (!form.isConnected) dirtyForms.current.delete(form);
    setDirty(dirtyForms.current.size > 0);
  }, []);

  const markSaved = useCallback(() => {
    if (submitted.current) dirtyForms.current.delete(submitted.current);
    submitted.current = null;
    sync();
  }, [sync]);

  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return;

    const isDirty = () => {
      sync();
      return dirtyForms.current.size > 0;
    };
    const onInput = (event: Event) => {
      const form = (event.target as HTMLInputElement).form;
      if (form && !dirtyForms.current.has(form)) {
        dirtyForms.current.add(form);
        setDirty(true);
      }
    };
    const onSubmit = (event: Event) => {
      submitted.current = event.target as HTMLFormElement;
    };
    const onClick = (event: MouseEvent) => {
      // Selectable list entries only: `button.cms-list-item`, or the plain
      // select button inside a div item (testimonials). Delete buttons
      // (.cms-btn) inside sub-rows such as itinerary items are not guarded.
      const trigger = (event.target as HTMLElement).closest(
        "button.cms-list-item, .cms-list-item > button:not(.cms-btn), .cms-tab, [data-discards-form]",
      );
      if (!trigger || !isDirty()) return;
      if (!window.confirm(DISCARD_MESSAGE)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      dirtyForms.current.clear();
      setDirty(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s")
        return;
      event.preventDefault();
      const focused = (document.activeElement as HTMLElement | null)?.closest(
        "form",
      );
      const form =
        focused && root.contains(focused)
          ? focused
          : [...dirtyForms.current].find((f) => f.isConnected);
      form?.requestSubmit();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty()) event.preventDefault();
    };

    root.addEventListener("input", onInput);
    root.addEventListener("submit", onSubmit, true);
    root.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      root.removeEventListener("input", onInput);
      root.removeEventListener("submit", onSubmit, true);
      root.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [rootRef, enabled, sync]);

  return { dirty, markSaved };
}
