import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()
crons.interval('give back old holds', { hours: 6 }, internal.pay.sweep, {})
export default crons
