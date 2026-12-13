import { type ComponentRef, type RefObject, useEffect, useState } from "react";
import { Keyboard, Platform, TextInput, type View } from "react-native";

type ViewInstance = ComponentRef<typeof View>;

/**
 * Where the on-screen keyboard's top edge is, in window coordinates (null while it is hidden).
 * Android draws the app edge to edge, so the window is not resized for the keyboard: screens use
 * this to make room themselves.
 */
export function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) =>
      setTop(e.endCoordinates.screenY),
    );
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () =>
      setTop(null),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return top;
}

/** How much of `view` the keyboard covers (0 when hidden, or when the system already resized the window). */
export function useKeyboardOverlap(view: RefObject<ViewInstance | null>): number {
  const top = useKeyboardTop();
  const [overlap, setOverlap] = useState(0);
  useEffect(() => {
    if (top === null) {
      setOverlap(0);
      return;
    }
    view.current?.measureInWindow((_x: number, y: number, _w: number, h: number) =>
      setOverlap(Math.max(0, Math.round(y + h - top))),
    );
  }, [top, view]);
  return overlap;
}

/** Bottom of the focused text field in window coordinates, for scrolling it above the keyboard. */
export function focusedInputBottom(): Promise<number | null> {
  const input = TextInput.State.currentlyFocusedInput() as unknown as ViewInstance | null;
  if (!input?.measureInWindow) return Promise.resolve(null);
  return new Promise((resolve) =>
    input.measureInWindow((_x: number, y: number, _w: number, h: number) => resolve(y + h)),
  );
}
