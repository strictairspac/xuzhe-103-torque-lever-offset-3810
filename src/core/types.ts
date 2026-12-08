export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone; color?: string; filled?: boolean }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

export type BatchCode = 'A' | 'B'
export type ReceiptFieldKey = 'arm' | 'extension' | 'angle'
export type Receipt = {
  key: string
  batch: BatchCode
  batchLabel: string
  receiptId: string
  station: string
  name: string
  arm?: number
  extension?: number
  angle?: number
  note: string
  receivedAt: string
}
export type FieldSource = { batch: BatchCode; batchLabel: string; receiptId: string; value: number }
export type MergedField = {
  key: ReceiptFieldKey
  label: string
  unit: string
  value: number | null
  sources: FieldSource[]
  conflict: boolean
  missing: boolean
}
export type MergedConfig = {
  station: string
  name: string
  status: 'ready' | 'pending' | 'incomplete'
  fields: MergedField[]
  batches: BatchCode[]
}
export type ExperimentSignature = {
  id: string
  at: string
  note: string
  mode: 'ready-only' | 'hold'
  stationCount: number
  usableCount: number
  pendingCount: number
  incompleteCount: number
  coverage: { totalFields: number; sourcedFields: number; byBatch: Record<BatchCode, number> }
  parameters: Parameters
  configs: MergedConfig[]
  receipts: Receipt[]
}
export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  receipts: Receipt[]
  signatures: ExperimentSignature[]
  role: Role
}
