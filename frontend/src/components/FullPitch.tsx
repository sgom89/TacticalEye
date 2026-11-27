export const FIELD_W = 105
export const FIELD_H = 68

/** Líneas de un campo completo (105x68) para formaciones y mapas de calor. */
export default function FullPitchLines() {
  const midY = FIELD_H / 2
  return (
    <g stroke="#dff3e7" strokeWidth={0.4} fill="none" opacity={0.7}>
      <rect x={0} y={0} width={FIELD_W} height={FIELD_H} />
      <line x1={FIELD_W / 2} y1={0} x2={FIELD_W / 2} y2={FIELD_H} />
      <circle cx={FIELD_W / 2} cy={midY} r={9.15} />
      <circle cx={FIELD_W / 2} cy={midY} r={0.7} fill="#dff3e7" />
      {/* área grande */}
      <rect x={0} y={midY - 20.16} width={16.5} height={40.32} />
      <rect x={FIELD_W - 16.5} y={midY - 20.16} width={16.5} height={40.32} />
      {/* área pequeña */}
      <rect x={0} y={midY - 9.16} width={5.5} height={18.32} />
      <rect x={FIELD_W - 5.5} y={midY - 9.16} width={5.5} height={18.32} />
      {/* puntos de penalti */}
      <circle cx={11} cy={midY} r={0.6} fill="#dff3e7" />
      <circle cx={FIELD_W - 11} cy={midY} r={0.6} fill="#dff3e7" />
    </g>
  )
}
