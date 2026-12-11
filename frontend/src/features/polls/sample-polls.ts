export const categories = [
  'Technology',
  'Education',
  'Lifestyle',
  'Entertainment',
  'Community',
  'Business',
] as const
export type Category = (typeof categories)[number]

export type SamplePoll = {
  id: string
  category: Category
  question: string
  description: string
  options: readonly string[]
  votes: readonly number[]
  closes: string
  closingHours: number
}

export const heroPoll: SamplePoll = {
  id: 'weekend',
  category: 'Lifestyle',
  question: 'What makes a perfect weekend?',
  description: 'Pick the plan you would look forward to most.',
  options: ['A day in nature', 'Time with friends', 'A quiet day at home'],
  votes: [54, 32, 18],
  closes: 'In 2 days',
  closingHours: 48,
}

export const samplePolls: readonly SamplePoll[] = [
  {
    id: 'tools',
    category: 'Technology',
    question: 'Which tool belongs in every team’s toolkit?',
    description: 'Pick the tool that makes working together easier.',
    options: ['Shared documents', 'Async updates', 'Project boards'],
    votes: [81, 47, 30],
    closes: 'In 1 day',
    closingHours: 24,
  },
  {
    id: 'learning',
    category: 'Education',
    question: 'How do you learn a new skill best?',
    description: 'Choose the format that helps new ideas stick.',
    options: ['Hands-on projects', 'Short courses', 'Peer learning'],
    votes: [57, 32, 26],
    closes: 'In 5 days',
    closingHours: 120,
  },
  heroPoll,
  {
    id: 'movie',
    category: 'Entertainment',
    question: 'What should we watch at movie night?',
    description: 'Settle the genre debate before the snacks run out.',
    options: ['Comedy', 'Mystery', 'Sci-fi'],
    votes: [28, 32, 24],
    closes: 'In 3 days',
    closingHours: 72,
  },
  {
    id: 'community',
    category: 'Community',
    question: 'What should our neighborhood improve first?',
    description: 'Choose one idea for a more welcoming neighborhood.',
    options: ['A community garden', 'Safer cycling', 'More public events'],
    votes: [66, 29, 42],
    closes: 'In 6 days',
    closingHours: 144,
  },
  {
    id: 'meetings',
    category: 'Business',
    question: 'How often should a small team check in?',
    description: 'Find a rhythm that keeps everyone informed.',
    options: ['Every day', 'Once a week', 'As needed'],
    votes: [19, 29, 13],
    closes: 'In 4 days',
    closingHours: 96,
  },
]
export function sampleTotal(poll: SamplePoll) {
  return poll.votes.reduce((sum, votes) => sum + votes, 0)
}
