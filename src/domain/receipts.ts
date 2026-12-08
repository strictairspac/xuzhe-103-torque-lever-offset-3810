import type {
  BatchCode, FieldSource, Finding, MergedConfig, MergedField, Parameters, Receipt, ReceiptFieldKey, Result, Tone,
} from '../core/types'
import { numberLabel as format } from '../core/workspace'

export type BatchInfo = { code: BatchCode; label: string; description: string }

export const batches: BatchInfo[] = [
  { code: 'A', label: '甲批', description: '基准力臂与延长柄中心距' },
  { code: 'B', label: '乙批', description: '安装角补录' },
]

export const receiptFields: { key: ReceiptFieldKey; label: string; unit: string }[] = [
  { key: 'arm', label: '基准力臂', unit: 'mm' },
  { key: 'extension', label: '延长柄中心距', unit: 'mm' },
  { key: 'angle', label: '与基准轴夹角', unit: '°' },
]

/**
 * 两批共八条原始装配回执。甲批只有力臂和中心距，乙批只有安装角；
 * 103-3 另有同工位补录回执，基准力臂与甲批首发相差 184 mm。
 */
export const seedReceipts: Receipt[] = [
  {
    key: 'A:103-1', batch: 'A', batchLabel: '甲批', receiptId: 'R-A-101', station: '103-1', name: '直列延长',
    arm: 280, extension: 65, note: '甲批首发：基准力臂与延长柄中心距。', receivedAt: '2026-12-07T08:40:00+08:00',
  },
  {
    key: 'A:103-2', batch: 'A', batchLabel: '甲批', receiptId: 'R-A-102', station: '103-2', name: '直角接头',
    arm: 280, extension: 65, note: '甲批首发：基准力臂与延长柄中心距。', receivedAt: '2026-12-07T08:42:00+08:00',
  },
  {
    key: 'A:103-3', batch: 'A', batchLabel: '甲批', receiptId: 'R-A-103', station: '103-3', name: '反向内扣',
    arm: 280, extension: 65, note: '甲批首发：基准力臂与延长柄中心距。', receivedAt: '2026-12-07T08:44:00+08:00',
  },
  {
    key: 'A:103-3b', batch: 'A', batchLabel: '甲批', receiptId: 'R-A-104', station: '103-3', name: '反向内扣（同工位补录）',
    arm: 96, extension: 65, note: '同编号工位补录回执：基准力臂与甲批首发相差 184 mm，只进待核。', receivedAt: '2026-12-07T08:46:00+08:00',
  },
  {
    key: 'A:103-4', batch: 'A', batchLabel: '甲批', receiptId: 'R-A-105', station: '103-4', name: '斜接卡座',
    arm: 180, extension: 52, note: '甲批首发；乙批尚未补入安装角。', receivedAt: '2026-12-07T08:48:00+08:00',
  },
  {
    key: 'B:103-1', batch: 'B', batchLabel: '乙批', receiptId: 'R-B-201', station: '103-1', name: '直列延长',
    angle: 0, note: '乙批补录安装角。', receivedAt: '2026-12-07T10:05:00+08:00',
  },
  {
    key: 'B:103-2', batch: 'B', batchLabel: '乙批', receiptId: 'R-B-202', station: '103-2', name: '直角接头',
    angle: 90, note: '乙批补录安装角。', receivedAt: '2026-12-07T10:07:00+08:00',
  },
  {
    key: 'B:103-3', batch: 'B', batchLabel: '乙批', receiptId: 'R-B-203', station: '103-3', name: '反向内扣',
    angle: 180, note: '乙批补录安装角。', receivedAt: '2026-12-07T10:09:00+08:00',
  },
]

export function receiptsOfBatch(batch: BatchCode): Receipt[] {
  return seedReceipts.filter(receipt => receipt.batch === batch)
}

export function receiptFingerprint(receipt: Receipt) {
  return [receipt.batch, receipt.receiptId, receipt.station, receipt.arm ?? '-', receipt.extension ?? '-', receipt.angle ?? '-'].join('|')
}

function fieldSource(receipt: Receipt, value: number): FieldSource {
  return { batch: receipt.batch, batchLabel: receipt.batchLabel, receiptId: receipt.receiptId, value }
}

export function mergeReceipts(receipts: Receipt[]): MergedConfig[] {
  const stations = [...new Set(receipts.map(receipt => receipt.station))].sort((left, right) =>
    left.localeCompare(right, 'zh-CN', { numeric: true }))
  return stations.map(station => {
    const rows = receipts.filter(receipt => receipt.station === station)
    const fields: MergedField[] = receiptFields.map(meta => {
      const sources = rows.flatMap(receipt => {
        const value = receipt[meta.key]
        return typeof value === 'number' ? [fieldSource(receipt, value)] : []
      })
      const values = new Set(sources.map(source => source.value))
      const conflict = values.size > 1
      return {
        ...meta,
        value: sources.length && !conflict ? sources[0].value : null,
        sources,
        conflict,
        missing: sources.length === 0,
      }
    })
    const status = fields.some(field => field.conflict) ? 'pending'
      : fields.some(field => field.missing) ? 'incomplete'
        : 'ready'
    return {
      station,
      name: rows[0]?.name ?? station,
      status,
      fields,
      batches: [...new Set(rows.map(row => row.batch))],
    }
  })
}

export type Calibration = { effective: number; error: number; setting: number | null; over: boolean; usable: boolean }

export function calibrateConfig(config: MergedConfig, parameters: Parameters): Calibration | null {
  if (config.status !== 'ready') return null
  const arm = config.fields.find(field => field.key === 'arm')?.value
  const extension = config.fields.find(field => field.key === 'extension')?.value
  const angle = config.fields.find(field => field.key === 'angle')?.value
  if (arm === null || arm === undefined || extension === null || extension === undefined || angle === null || angle === undefined) return null
  const target = Number(parameters.target)
  const upper = Number(parameters.upper)
  const minimum = Number(parameters.minimum)
  const effective = arm + extension * Math.cos(angle * Math.PI / 180)
  const error = 100 * (effective / arm - 1)
  const setting = effective < minimum ? null : target * arm / effective
  const usable = setting !== null && setting <= upper
  return { effective, error, setting, over: setting === null || setting > upper, usable }
}

export type ExperimentStats = {
  stationCount: number
  readyCount: number
  usableCount: number
  pendingCount: number
  incompleteCount: number
  overCount: number
  coverage: { totalFields: number; sourcedFields: number; byBatch: Record<BatchCode, number> }
}

export function experimentStats(configs: MergedConfig[], parameters: Parameters): ExperimentStats {
  const coverage = { totalFields: configs.length * receiptFields.length, sourcedFields: 0, byBatch: { A: 0, B: 0 } as Record<BatchCode, number> }
  for (const config of configs) {
    for (const field of config.fields) {
      if (field.sources.length) coverage.sourcedFields += 1
      for (const batch of ['A', 'B'] as BatchCode[]) {
        if (field.sources.some(source => source.batch === batch)) coverage.byBatch[batch] += 1
      }
    }
  }
  const calibrations = configs.map(config => calibrateConfig(config, parameters))
  return {
    stationCount: configs.length,
    readyCount: configs.filter(config => config.status === 'ready').length,
    usableCount: calibrations.filter(row => row?.usable).length,
    pendingCount: configs.filter(config => config.status === 'pending').length,
    incompleteCount: configs.filter(config => config.status === 'incomplete').length,
    overCount: calibrations.filter(row => row && !row.usable).length,
    coverage,
  }
}

export function statusLabel(status: MergedConfig['status']) {
  return { ready: '已核清', pending: '待核冲突', incomplete: '资料不全' }[status]
}

export function evaluateConfigs(configs: MergedConfig[], parameters: Parameters): Result {
  const ready = configs.filter(config => config.status === 'ready')
  const excluded = configs.filter(config => config.status !== 'ready')
  const rows = ready.flatMap(config => {
    const calibration = calibrateConfig(config, parameters)
    return calibration ? [{ config, calibration }] : []
  })
  const usable = rows.filter(row => row.calibration.usable).length
  const target = Number(parameters.target)
  const upper = Number(parameters.upper)
  const findings: Finding[] = rows.map(row => ({
    id: row.config.station,
    title: `${row.config.name} · ${row.config.station}`,
    tone: row.calibration.usable ? 'good' : 'warn',
    value: row.calibration.setting === null ? '无可用设定' : `${format(row.calibration.setting)} N·m`,
    detail: `有效力臂 ${format(row.calibration.effective)} mm，未补偿偏差 ${format(row.calibration.error)}%。${row.calibration.setting === null ? '力臂过短或方向反转。' : row.calibration.over ? '建议值超出刻度盘。' : '刻度可用。'}`,
  }))
  for (const config of excluded) {
    const tone: Tone = config.status === 'pending' ? 'warn' : 'neutral'
    findings.push({
      id: `excluded:${config.station}`,
      title: `${config.name} · ${config.station}`,
      tone,
      value: statusLabel(config.status),
      detail: config.status === 'pending'
        ? `同工位数值矛盾（${config.fields.filter(field => field.conflict).map(field => field.label).join('、')}），不参与校量。`
        : `缺少${config.fields.filter(field => field.missing).map(field => field.label).join('、')}，不参与校量。`,
    })
  }
  return {
    headline: !ready.length ? '已核清配置不足，暂不生成校量' : rows.some(row => !row.calibration.usable) ? '部分已核清设置超出演示条件' : '已核清配置均有可用刻度',
    summary: `本轮目标为 ${format(target)} N·m。仅 ${ready.length} 个已核清工位参与校量；待核冲突与资料不全配置留在实验单中，不计入可用数。`,
    metrics: [
      { label: '可用刻度', value: `${usable} / ${ready.length}`, detail: '仅限已核清且未超刻度上限的配置' },
      { label: '未补偿最大偏差', value: `${format(Math.max(0, ...rows.map(row => Math.abs(row.calibration.error))))}%`, detail: '按原刻度施力时的最大绝对偏差' },
      { label: '刻度上限', value: `${format(upper)} N·m`, detail: '本轮示教刻度盘' },
      { label: '未参与校量', value: `${excluded.length} 个工位`, detail: '待核冲突与资料不全配置只列待核' },
    ],
    findings,
    plot: {
      title: '已核清配置的建议设定与刻度上限', unit: 'N·m', variant: 'bars',
      marks: rows.flatMap(row => row.calibration.setting === null ? [] : [{
        label: `${row.config.name} · ${row.config.station}`,
        value: row.calibration.setting,
        limit: upper,
      }]),
    },
  }
}
