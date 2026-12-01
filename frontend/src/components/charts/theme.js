export const CHART = {
  blue: '#2F81F7',
  cyan: '#2DD4E8',
  amber: '#F5A524',
  red: '#F04452',
  green: '#2FBF71',
  violet: '#8B7CF6',
  grid: '#172842',
  axis: '#5e7593',
  tooltip: '#071322',
}

export const axisProps = {
  tick: { fill: CHART.axis, fontSize: 9, fontFamily: 'Inter Variable, Inter, sans-serif' },
  tickLine: false,
  axisLine: { stroke: 'rgba(148,178,220,0.08)' },
  tickMargin: 6,
}

export const gridProps = {
  stroke: CHART.grid,
  strokeDasharray: '2 4',
  vertical: false,
}

export const tooltipStyle = {
  background: 'rgba(7,19,34,0.97)',
  border: '1px solid rgba(148,178,220,0.16)',
  borderRadius: 8,
  boxShadow: '0 18px 45px -12px rgba(0,0,0,0.8)',
  padding: '8px 10px',
  fontSize: 10,
}
