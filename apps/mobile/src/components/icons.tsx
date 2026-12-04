import type { ColorValue } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

type P = { color: ColorValue; size?: number };

/** Small line icons for the tab bar (decorative: the tab label names the screen). */
export function TempleIcon({ color, size = 24 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Path d="M12 2l1.5 3h-3L12 2zM8 8h8l-1-3H9L8 8zM5 21V11h14v10M3 21h18M5 11l7-3 7 3M10 21v-5h4v5" />
    </Svg>
  );
}
export function TicketIcon({ color, size = 24 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Path d="M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4V7zM14 7v10" />
    </Svg>
  );
}
export function PersonIcon({ color, size = 24 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </Svg>
  );
}
