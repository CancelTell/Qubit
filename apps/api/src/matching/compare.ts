type Evidence = { skill: string; contribution: string; check: string }
type Requirements = { required: string[]; desired: string[] }

export function compare(requirements: Requirements, examples: Evidence[]) {
  const normalize = (text: string) => text.trim().toLowerCase()
  function inspect(skill: string) {
    const exampleIndex = examples.findIndex((e) => normalize(e.skill) === normalize(skill))
    return { skill, exampleIndex: exampleIndex < 0 ? null : exampleIndex }
  }
  const required = requirements.required.map(inspect)
  const desired = requirements.desired.map(inspect)
  const gap = required.find((item) => item.exampleIndex === null)
  return {
    required,
    desired,
    next: gap
      ? { action: 'add_example' as const, skill: gap.skill }
      : { action: 'review_examples' as const, skill: null },
  }
}
