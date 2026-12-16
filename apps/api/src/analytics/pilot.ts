export type Participant = {
  code: string
  group: 'qubit' | 'control'
  direction: string
  task: string
  work?: { project: string; contribution: string; check: string }
  advice: 'useful' | 'general' | 'wrong' | 'missing'
  review: { correct: boolean; help: boolean; explanation: string } | null
  solution: string
  events: { kind: string; training: boolean }[]
  timing?: { minutes: number; checked: boolean }
}

export function blind(rows: Participant[]) {
  return rows
    .map(({ code, direction, task, solution, review }) => ({
      code,
      direction,
      task,
      solution,
      explanation: review?.explanation ?? '',
    }))
    .sort((a, b) => a.code.localeCompare(b.code))
}

export function grade(p: Participant) {
  if (!p.review || !p.solution.trim()) return null
  if (!p.review.correct) return 0
  return p.review.help || !p.review.explanation.trim() ? 1 : 2
}

function groups<T>(rows: Participant[], calc: (group: Participant[]) => T) {
  const seen = new Set<string>(),
    tasks = new Map<string, string>()
  for (const p of rows) {
    if (!p.code || seen.has(p.code)) throw Error('Повтор кода')
    seen.add(p.code)
    if (tasks.has(p.direction) && tasks.get(p.direction) !== p.task)
      throw Error('Нужна общая задача направления')
    tasks.set(p.direction, p.task)
  }
  return {
    qubit: calc(rows.filter((x) => x.group === 'qubit')),
    control: calc(rows.filter((x) => x.group === 'control')),
  }
}

export function evaluate(rows: Participant[]) {
  const result = groups(rows, (group) => ({
    total: group.length,
    k2: group.filter(
      (x) => x.work?.contribution.trim() && x.work.check.trim() && x.work.project.trim(),
    ).length,
    k5: group.filter((x) => x.advice === 'useful').length,
    k8: group.filter((x) => grade(x) === 2).length,
    missing: group.filter((x) => grade(x) === null).length,
  }))
  const { qubit: q, control: c } = result
  return {
    ...result,
    deltaPP:
      q.total && c.total ? Math.round((q.k8 / q.total - c.k8 / c.total) * 10000) / 100 : null,
  }
}

export function outcomes(rows: Participant[]) {
  const report = groups(rows, (group) => {
    const real = group.map((x) => new Set(x.events.filter((e) => !e.training).map((e) => e.kind)))
    const count = (...kinds: string[]) =>
      real.filter((events) => kinds.some((k) => events.has(k))).length
    const timings = group.flatMap((x) => (x.timing ? [x.timing] : []))
    if (timings.some((x) => x.minutes < 0 || !Number.isFinite(x.minutes)))
      throw Error('Проверьте время')
    const times = timings
      .filter((t) => t.checked)
      .map((t) => t.minutes)
      .sort((a, b) => a - b)
    const checked = times.length,
      submitted = timings.length
    const median =
      checked && checked === submitted
        ? (Number(times[Math.floor((checked - 1) / 2)]) + Number(times[Math.floor(checked / 2)])) /
          2
        : null
    return {
      total: group.length,
      k3: count('invited'),
      k6: count('job', 'internship'),
      job: count('job'),
      internship: count('internship'),
      unknown: real.filter(
        (s) =>
          s.has('sent') &&
          !['rejected', 'invited', 'interview', 'job', 'internship'].some((k) => s.has(k)),
      ).length,
      rejected: count('rejected'),
      submitted,
      checked,
      coverage: submitted ? checked / submitted : null,
      median,
    }
  })
  if ([report.control, report.qubit].some((x) => x.checked !== x.submitted)) {
    report.qubit.median = null
    report.control.median = null
  }
  return report
}
