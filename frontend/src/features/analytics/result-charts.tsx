import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  PieChart,
  Pie,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useReducedMotion } from 'motion/react'

export function ResultCharts({
  choices,
  participation,
  exclusive,
}: {
  choices: { label: string; votes: number }[]
  participation: { day: string; ballots: number }[]
  exclusive: boolean
}) {
  const animate = !useReducedMotion()
  return (
    <div aria-hidden="true" className="wizard-fields">
      <ResponsiveContainer width="100%" height={230} minWidth={0}>
        <BarChart data={choices} margin={{ top: 10, bottom: 10 }}>
          <CartesianGrid
            strokeDasharray="3 3"
            opacity={0.25}
            vertical={false}
          />
          <XAxis dataKey="label" tick={false} />
          <YAxis allowDecimals={false} width={38} />
          <Tooltip cursor={{ fill: 'transparent' }} />
          <Bar
            dataKey="votes"
            name="Selections"
            fill="#8b72e8"
            radius={[5, 5, 0, 0]}
            isAnimationActive={animate}
          />
        </BarChart>
      </ResponsiveContainer>
      {exclusive && choices.some(({ votes }) => votes > 0) && (
        <ResponsiveContainer width="100%" height={200} minWidth={0}>
          <PieChart>
            <Pie
              data={choices.map((choice, index) => ({
                ...choice,
                fill: ['#8b72e8', '#bdaafb', '#7182dc', '#c292dc', '#5f4fbc'][
                  index % 5
                ],
              }))}
              nameKey="label"
              dataKey="votes"
              innerRadius={45}
              outerRadius={75}
              isAnimationActive={animate}
            />
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      )}
      {participation.length > 1 && (
        <ResponsiveContainer width="100%" height={200} minWidth={0}>
          <AreaChart data={participation}>
            <CartesianGrid
              strokeDasharray="3 3"
              opacity={0.25}
              vertical={false}
            />
            <XAxis
              dataKey="day"
              tickFormatter={(day: string) => day.slice(5)}
            />
            <YAxis allowDecimals={false} width={38} />
            <Tooltip cursor={{ stroke: '#8b72e8' }} />
            <Area
              dataKey="ballots"
              name="Ballots"
              stroke="#8b72e8"
              fill="#8b72e8"
              fillOpacity={0.2}
              isAnimationActive={animate}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}
