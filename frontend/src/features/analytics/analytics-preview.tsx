import { useReducedMotion } from 'motion/react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Count } from '@/features/polls/ballot-demo'

const trend = [
  { day: 'Mon', votes: 24 },
  { day: 'Tue', votes: 38 },
  { day: 'Wed', votes: 29 },
  { day: 'Thu', votes: 51 },
  { day: 'Fri', votes: 46 },
  { day: 'Sat', votes: 62 },
  { day: 'Sun', votes: 72 },
]
const distribution = [
  { name: 'Nature', votes: 54, color: '#6D4AFF' },
  { name: 'Friends', votes: 32, color: '#A78BFA' },
  { name: 'Home', votes: 18, color: '#10B981' },
]
const axis = { fill: 'var(--muted)', fontSize: 12 }
const tip = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--text)',
}

export function AnalyticsPreview() {
  const reduced = useReducedMotion()
  return (
    <div className="analytics-grid">
      <section className="panel chart-card">
        <div className="card-meta">
          <h3>Participation trend</h3>
          <span className="open-status">Sample week</span>
        </div>
        <div className="chart-total">
          <span aria-hidden>
            <Count value={322} />
          </span>
          <span className="sr-only">322</span> <small>sample votes</small>
        </div>
        <div className="chart-area">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={trend}
              accessibilityLayer
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="4 4"
              />
              <XAxis
                dataKey="day"
                tick={axis}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                width={30}
                tick={axis}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={tip}
                itemStyle={{ color: 'var(--text)' }}
                cursor={{ fill: 'var(--canvas)' }}
              />
              <Bar
                name="Sample votes"
                dataKey="votes"
                fill="var(--primary)"
                radius={[5, 5, 0, 0]}
                isAnimationActive={!reduced}
                animationDuration={550}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <details className="chart-data">
          <summary>View trend data</summary>
          <table>
            <caption className="sr-only">
              Participation trend sample data
            </caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Votes</th>
              </tr>
            </thead>
            <tbody>
              {trend.map((row) => (
                <tr key={row.day}>
                  <th scope="row">{row.day}</th>
                  <td>{row.votes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
      <section className="panel chart-card">
        <div className="card-meta">
          <h3>Vote distribution</h3>
          <span className="open-status">Simulated live</span>
        </div>
        <div className="chart-area donut">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart accessibilityLayer>
              <Pie
                data={distribution}
                nameKey="name"
                dataKey="votes"
                innerRadius={52}
                outerRadius={76}
                paddingAngle={3}
                stroke="var(--surface)"
                isAnimationActive={!reduced}
                animationDuration={550}
              >
                {distribution.map(({ name, color }) => (
                  <Cell key={name} fill={color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={tip}
                itemStyle={{ color: 'var(--text)' }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="donut-label" aria-hidden>
            <Count value={104} />
            <small>sample votes</small>
          </div>
        </div>
        <table className="distribution-table">
          <caption className="sr-only">Sample vote distribution</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Option</th>
              <th scope="col">Votes</th>
            </tr>
          </thead>
          <tbody>
            {distribution.map(({ name, votes, color }) => (
              <tr key={name}>
                <th scope="row">
                  <i style={{ background: color }} />
                  {name}
                </th>
                <td>{votes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
