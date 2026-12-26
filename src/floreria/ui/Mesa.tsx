/** La mesa del taller: tres cubetas, tijeras, carrete y una etiqueta. Dibujo propio, sin fotos. */

const Rosa = ({
  x,
  y,
  r = 19,
  c = "#d98f8c",
}: {
  x: number;
  y: number;
  r?: number;
  c?: string;
}) => (
  <g transform={`translate(${x} ${y}) scale(${r / 20})`}>
    <path d="M-9 13q9 14 18 0l5 9q-14 9-28 0z" fill="#3f6d57" />
    <circle r="20" fill={c} />
    <path d="M-20 0a20 20 0 0 0 40 0q-6 12-20 12T-20 0" fill="#8e3b46" opacity=".32" />
    <path
      d="M-13 2C-13-14 13-14 13 1S-8 13-8 2 8-7 8 2-3 7-3 2"
      fill="none"
      stroke="#8e3b46"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </g>
);

const Hortensia = ({ x, y }: { x: number; y: number }) => {
  const puntos = [
    [-20, 4],
    [-9, 16],
    [8, 17],
    [21, 5],
    [18, -12],
    [3, -21],
    [-14, -14],
    [-6, 0],
    [8, -3],
    [0, 8],
  ] as const;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="25" fill="#8fa6b8" />
      {puntos.map(([a, b], i) => (
        <g key={i} transform={`translate(${a} ${b})`} fill={b > 5 ? "#a9bccb" : "#d3dfe8"}>
          <circle cx="-4" cy="-4" r="5" />
          <circle cx="4" cy="-4" r="5" />
          <circle cx="-4" cy="4" r="5" />
          <circle cx="4" cy="4" r="5" />
          <circle r="2" fill="#5f7688" />
        </g>
      ))}
    </g>
  );
};

const Eucalipto = ({ x, giro }: { x: number; giro: number }) => (
  <g transform={`translate(${x} 262) rotate(${giro})`}>
    <path d="M0 0V-168" stroke="#5b7a68" strokeWidth="4" fill="none" />
    {[-40, -64, -88, -112, -134, -152].map((y, i) => (
      <g key={y}>
        <ellipse
          cx="-14"
          cy={y}
          rx={15 - i}
          ry={11 - i}
          fill="#7fa08c"
          transform={`rotate(24 -14 ${y})`}
        />
        <ellipse
          cx="14"
          cy={y - 8}
          rx={15 - i}
          ry={11 - i}
          fill="#a5bfae"
          transform={`rotate(-24 14 ${y - 8})`}
        />
      </g>
    ))}
    <ellipse cy="-172" rx="7" ry="11" fill="#a5bfae" />
  </g>
);

const Tallos = ({ d }: { d: string }) => (
  <path d={d} stroke="#4a7a5f" strokeWidth="5" fill="none" />
);

const Cubeta = ({ x, ancho = 104 }: { x: number; ancho?: number }) => {
  const a = ancho / 2;
  return (
    <g transform={`translate(${x} 222)`}>
      <ellipse cx="8" cy="112" rx={a + 6} ry="9" fill="#6d4a2a" opacity=".45" />
      <path d={`M${-a} 0H${a}L${a - 14} 110H${-a + 14}z`} fill="#a9b1b0" />
      <path d={`M${a - 34} 0H${a}L${a - 14} 110H${a - 38}z`} fill="#7f8988" />
      <path d={`M${-a + 12} 6h12l10 98h-11z`} fill="#d5dbda" />
      <path d={`M${-a + 5} 38H${a - 5}M${-a + 9} 72H${a - 9}`} stroke="#747e7d" strokeWidth="2.5" />
      <rect x={-a - 4} y="-6" width={ancho + 8} height="11" rx="5.5" fill="#c3cac9" />
    </g>
  );
};

export function Mesa({ className }: { className?: string }) {
  return (
    <svg
      viewBox="50 0 660 430"
      preserveAspectRatio="xMidYMax slice"
      className={className}
      role="img"
      aria-label="Mesa de trabajo con cubetas de flores, tijeras y un carrete de hilo"
    >
      <rect width="760" height="430" fill="#e9c9c3" />
      <path d="M0 0H760V54H0z" fill="#dfb8b1" />
      <g stroke="#c99e96" strokeWidth="2">
        <path d="M0 54H760" />
      </g>
      {/* tijeras y cinta colgadas */}
      <g transform="translate(640 54)">
        <path d="M0 0v18" stroke="#6d4a2a" strokeWidth="4" />
        <circle cy="48" r="30" fill="#c98b3d" />
        <circle cy="48" r="20" fill="#e7bd80" />
        <circle cy="48" r="9" fill="#e9c9c3" />
        <path d="M27 58q10 40-4 74" stroke="#c98b3d" strokeWidth="8" fill="none" />
      </g>

      <Eucalipto x={372} giro={-20} />
      <Eucalipto x={392} giro={2} />
      <Eucalipto x={410} giro={22} />
      <Tallos d="M180 250Q160 190 122 152M190 250Q184 170 168 118M200 250Q208 170 222 126M210 250Q232 190 268 160M196 250V172" />
      <Rosa x={122} y={146} />
      <Rosa x={168} y={110} r={22} c="#e8b3ab" />
      <Rosa x={222} y={118} />
      <Rosa x={270} y={152} c="#e8b3ab" />
      <Rosa x={196} y={164} r={23} />
      <Rosa x={150} y={190} r={18} c="#f3ddd6" />
      <Rosa x={242} y={192} r={18} c="#f3ddd6" />
      <Tallos d="M570 250Q548 200 528 172M580 250V160M592 250Q612 204 634 178" />
      <Hortensia x={524} y={166} />
      <Hortensia x={636} y={172} />
      <Hortensia x={580} y={144} />

      <rect y="300" width="760" height="130" fill="#b88753" />
      <path d="M0 300H760V310H0z" fill="#d2a572" />
      <path d="M0 384H760V430H0z" fill="#8f6236" />
      <path
        d="M0 336q200-9 380 0t380-2M0 362q170 8 350 0t410 4"
        stroke="#9f7141"
        strokeWidth="2"
        fill="none"
      />
      <Cubeta x={196} />
      <Cubeta x={392} ancho={92} />
      <Cubeta x={580} ancho={110} />

      {/* tijeras */}
      <g transform="translate(300 358) rotate(-9)">
        <path d="M4 5 96-9l4 5L8 14z" fill="#5d6665" />
        <path d="M4-5 98 9l3-6L8-14z" fill="#d5dbda" />
        <circle r="3.5" fill="#1f2924" />
        <ellipse
          cx="-28"
          cy="13"
          rx="20"
          ry="11"
          fill="none"
          stroke="#8e3b46"
          strokeWidth="8"
          transform="rotate(-20 -28 13)"
        />
        <ellipse
          cx="-28"
          cy="-13"
          rx="20"
          ry="11"
          fill="none"
          stroke="#8e3b46"
          strokeWidth="8"
          transform="rotate(20 -28 -13)"
        />
      </g>
      {/* carrete */}
      <g transform="translate(484 326)">
        <path d="M22 34q40 14 66 4t48 4" stroke="#e7d2ae" strokeWidth="3" fill="none" />
        <rect x="-20" y="0" width="40" height="36" fill="#e7d2ae" />
        <path d="M-20 8h40M-20 16h40M-20 24h40" stroke="#c4a877" strokeWidth="2.5" />
        <rect x="-25" y="-6" width="50" height="8" rx="3" fill="#6d4a2a" />
        <rect x="-25" y="34" width="50" height="8" rx="3" fill="#6d4a2a" />
      </g>
      {/* recortes */}
      <path
        d="M92 372l34-12M112 384l30 4M640 366l30-14"
        stroke="#4a7a5f"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M150 366q10-13 22-6-7 13-22 6M676 372q9-14 22-8-6 13-22 8" fill="#7fa08c" />
    </svg>
  );
}
