/** The website build of the app has no voice input (the phone app does). */
export function VoiceButton(_: {
  disabled: boolean;
  onText: (text: string) => void;
  onFinal: (text: string) => void;
  onProblem: (message: string) => void;
}) {
  return null;
}
