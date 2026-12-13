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
export function CalendarIcon({ color, size = 24 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Path d="M4 6h16v15H4zM4 10h16M8 3v5M16 3v5" />
      <Circle cx={12} cy={15} r={1.6} fill={color} />
    </Svg>
  );
}
/** Narad ji's mark: his veena (we do not depict the sage himself). */
export function VeenaIcon({ color, size = 24 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Path d="M8 24 L24 8" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path
        d="M13 17.5l1.5 1.5M16 14.5l1.5 1.5M19 11.5l1.5 1.5"
        stroke={color}
        strokeWidth={1.2}
        strokeLinecap="round"
      />
      <Circle cx={9} cy={23} r={4} fill={color} />
      <Circle cx={23.5} cy={8.5} r={2.6} fill={color} />
    </Svg>
  );
}

/** Inline action icons (decorative: the button around them carries the label). */
export function TrashIcon({ color, size = 20 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </Svg>
  );
}
export function PinIcon({ color, size = 20 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Path d="M12 21s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z" />
      <Circle cx={12} cy={9} r={2.5} />
    </Svg>
  );
}
export function ShareIcon({ color, size = 20 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Circle cx={18} cy={5} r={2.5} />
      <Circle cx={6} cy={12} r={2.5} />
      <Circle cx={18} cy={19} r={2.5} />
      <Path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
    </Svg>
  );
}
export function MicIcon({ color, size = 22 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Path d="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3" />
    </Svg>
  );
}
export function SearchIcon({ color, size = 20 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2}>
      <Circle cx={11} cy={11} r={7} />
      <Path d="M20 20l-4-4" />
    </Svg>
  );
}
export function ClockIcon({ color, size = 18 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </Svg>
  );
}
export function RouteIcon({ color, size = 22 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8}>
      <Circle cx={6} cy={19} r={2} />
      <Circle cx={18} cy={5} r={2} />
      <Path d="M8 19h7a3 3 0 000-6H9a3 3 0 010-6h7" />
    </Svg>
  );
}
