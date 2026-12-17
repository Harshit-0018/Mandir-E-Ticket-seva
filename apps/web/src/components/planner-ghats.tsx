/** Decorative riverside silhouette, independent of the temples in a plan. */
export function PlannerGhats() {
  return (
    <svg viewBox="0 0 720 244" aria-hidden="true" className="w-full text-primary" fill="currentColor">
      <circle cx="436" cy="117" r="71" className="fill-accent" opacity=".55" />
      <circle cx="436" cy="117" r="82" fill="none" className="stroke-accent" opacity=".65" />
      <path opacity=".1" d="M0 108q55-29 121 4t139 13q95-37 159 6t140-19q98-49 161-12v84H0Z" />
      <path d="M0 145q105-35 250-3t260-1q100-34 210-12v63H0Z" opacity=".14" />
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M250 62q9-2 14 6q1-10 12-13m15 27q6-3 11 4q2-8 9-9m-10-36q6 0 9 5q2-7 10-9" />
      </g>
      {[
        [20, 1],
        [81, 0.68],
        [143, 1.35],
        [205, 0.76],
        [259, 0.47],
        [538, 0.51],
        [591, 0.86],
        [658, 1.14],
        [712, 0.7],
      ].map(([x = 0, s = 1]) => (
        <g key={x} transform={`translate(${x} 174) scale(${s})`}>
          <path d="M-27 0v-36h-5v-5h6q16-16 21-52H5q5 36 21 52h6v5h-5V0Z" />
          <path d="M-7-94v-4h5v-14h2v14h7v4zM0-112q8-4 17 3l-17 4Z" />
          <path
            d="M-8 0v-18q0-8 8-12q8 4 8 12V0m-31-37h46v3h-46zm3-9h40v2h-40zm5-10h30v2h-30zm4-10h22v2h-22zm4-10H7v2H-7z"
            className="fill-surface-muted"
          />
        </g>
      ))}
      <path d="M0 170h312v6h-312zm0 9h327v5H0zm0 8h342v5H0zm510-17h210v6H510zm-14 9h224v5H496zm-12 8h236v5H484z" />
      <path d="M0 193h720v51H0Z" opacity=".08" />
      <g stroke="currentColor" strokeWidth="2" opacity=".42" strokeLinecap="round">
        <path d="M35 205h131m44 0h62m-179 10h136m-185 12h96m365-23h131m-35 12h92m-175 10h75m-200-29h39m-29 9h58m-53 9h35m-18 9h28" />
      </g>
      <path d="M290 211q50 7 99-2l-16 10h-68zm29 0v-11q18-13 42 0v11h-4v-9q-18-11-34 0v9z" />
    </svg>
  );
}
