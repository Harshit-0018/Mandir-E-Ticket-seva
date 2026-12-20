import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { useColors } from "@/lib/theme";

// Original decorative riverfront. All shapes ship with the app and need no network.
function Shrine({
  x,
  y,
  scale,
  ink,
  light,
}: {
  x: number;
  y: number;
  scale: number;
  ink: string;
  light: string;
}) {
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`} fill={ink}>
      <Path d="M0 0V-91" stroke={ink} strokeWidth="1.4" />
      <Path d="M0 -91Q6 -94 16 -88L1 -84ZM-3 -76L0 -82L3 -76Z" />
      <Rect x="-6" y="-76" width="12" height="4" rx="2" />
      <Path d="M-17 -28Q-14 -56 -4 -71H4Q14 -56 17 -28Z" />
      <Path
        d="M-11 -28Q-10 -49 -2 -69M-5 -28L-1 -67M6 -28L1 -67M12 -28Q10 -50 3 -69M-15 -35H15M-13 -42H13M-11 -49H11M-8 -56H8M-6 -63H6"
        fill="none"
        stroke={light}
        strokeWidth=".85"
      />
      <Path d="M-21 -28H21L17 -22H-17ZM-18 -21H18V0H-18Z" />
      <Path d="M-4 0V-11Q-4 -15 0 -17Q4 -15 4 -11V0ZM-14 -5V-15H-10V-5ZM10 -5V-15H14V-5Z" fill={light} />
    </G>
  );
}

export function Ghats() {
  const c = useColors(),
    ink = c.primary,
    light = c.background;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 190 144" accessible={false} pointerEvents="none">
      <Circle cx="104" cy="65" r="49" fill="#E6A14F" opacity=".17" />
      <Circle cx="104" cy="65" r="41" fill="#E8AB60" />
      <Path d="M13 58H80M37 54H68M152 47H188M160 42H177M20 78H92" stroke={light} strokeWidth="1.7" />
      <Path
        d="M9 42q6 -2 10 3q3 -7 9 -7M33 27q4 -1 7 3q2 -5 7 -5M47 40q3 -1 5 2q2 -4 5 -4"
        fill="none"
        stroke={ink}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <G opacity=".46" fill={ink}>
        <Path d="M28 105V97H40V91H53V96H70V87H86V92H103V107H28ZM148 100V66H163V62H185V100Z" />
        <Shrine x={66} y={99} scale={0.36} ink={ink} light={light} />
        <Shrine x={175} y={86} scale={0.52} ink={ink} light={light} />
      </G>
      <Shrine x={127} y={94} scale={1} ink={ink} light={light} />
      <Shrine x={94} y={99} scale={0.61} ink={ink} light={light} />
      <Shrine x={157} y={97} scale={0.62} ink={ink} light={light} />
      <Path d="M72 107V99H111V94H146V97H170V88H189V116H60V112H67V107Z" fill={ink} />
      <Path
        d="M72 107H95L102 97H145M67 112H90L99 101H149M102 106H144L150 115M100 111H140L144 116M157 103H165M170 103H178"
        stroke={light}
        strokeWidth="1.3"
        fill="none"
      />
      <Path
        d="M5 117H184M80 122H169M94 127H122M130 127H145M107 132H134M116 137H124M20 129H55M31 134H44M0 110H49"
        stroke={ink}
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity=".52"
      />
      <Path d="M10 116Q28 122 63 114L54 124H22ZM24 116Q28 101 39 107Q44 109 46 116Z" fill={ink} />
      <Path d="M50 109L67 126" stroke={ink} strokeWidth="1.7" />
    </Svg>
  );
}
