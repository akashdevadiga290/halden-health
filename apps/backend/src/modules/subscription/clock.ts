/**
 * Resolves an optional simulated/explicit timestamp into a valid Date instance,
 * defaulting to wall-clock `new Date()`.
 */
export function resolveClockDate(input?: Date | string | number): Date {
  if (input === undefined) {
    return new Date()
  }
  const date = input instanceof Date ? new Date(input.getTime()) : new Date(input)
  if (Number.isNaN(date.getTime())) {
    return new Date()
  }
  return date
}

/**
 * Deterministic virtual clock enabling automated tests to simulate months of
 * subscription renewals and day 1/3/7 retry schedules without real-time waits.
 */
export class SubscriptionTestClock {
  private currentTimeMs: number

  constructor(initialTime: Date | string | number = "2026-01-01T09:00:00.000Z") {
    this.currentTimeMs = resolveClockDate(initialTime).getTime()
  }

  /**
   * Returns a cloned Date representing the current simulated instant.
   */
  now(): Date {
    return new Date(this.currentTimeMs)
  }

  /**
   * Sets the simulated clock to an explicit Date or ISO timestamp.
   */
  set(target: Date | string | number): Date {
    this.currentTimeMs = resolveClockDate(target).getTime()
    return this.now()
  }

  /**
   * Advances the clock forward by the requested number of hours.
   */
  advanceHours(hours: number): Date {
    this.currentTimeMs += hours * 60 * 60 * 1000
    return this.now()
  }

  /**
   * Advances the clock forward by the requested number of UTC calendar days.
   */
  advanceDays(days: number): Date {
    const next = new Date(this.currentTimeMs)
    next.setUTCDate(next.getUTCDate() + days)
    this.currentTimeMs = next.getTime()
    return next
  }

  /**
   * Advances the clock forward by the requested number of UTC calendar months.
   */
  advanceMonths(months: number): Date {
    const next = new Date(this.currentTimeMs)
    next.setUTCMonth(next.getUTCMonth() + months)
    this.currentTimeMs = next.getTime()
    return next
  }
}
