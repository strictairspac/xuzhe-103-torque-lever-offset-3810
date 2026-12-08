import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { experimentStats, evaluateConfigs, mergeReceipts, receiptFingerprint, seedReceipts } from '../domain/receipts'
import { readState, writeState } from './storage'
import { validateFields } from './validation'
import type { BatchCode, Item, Parameters, Receipt, Role, Snapshot, State } from './types'

function freshState(): State {
  return {
    items: structuredClone(seedRecords),
    runs: [],
    handoffs: [],
    receipts: structuredClone(seedReceipts),
    signatures: [],
    role: 'operator',
  }
}

export function createWorkspace() {
  let current: State = readState() ?? freshState()
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const configs = mergeReceipts(current.receipts).filter(config => config.status === 'ready' && selected.includes(config.station))
      if (!configs.length) return '请至少选择一条已核清配置。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: configs.map(config => config.name + ' · ' + config.station),
          result: evaluateConfigs(configs, parameters),
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    /** 接收一批回执。以回执指纹判重，重试接收不会新增教具、可用或待核数量。 */
    receive(batch: BatchCode) {
      if (current.role !== 'operator') return '当前身份仅可接收原始回执。'
      const incoming = seedReceipts.filter(receipt => receipt.batch === batch)
      const known = new Set(current.receipts.map(receiptFingerprint))
      const fresh = incoming.filter(receipt => !known.has(receiptFingerprint(receipt)))
      if (!fresh.length) return ''
      return commit({ ...current, receipts: [...current.receipts, ...fresh.map(receipt => ({ ...receipt }))] })
    },
    /** 签发实验单：把当前配置、参数与原始回执快照一并留存。 */
    signExperiment(mode: 'ready-only' | 'hold', parameters: Parameters, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发实验单。'
      if (!note.trim()) return '请填写复核说明，写明争议工位的处理方式。'
      const configs = mergeReceipts(current.receipts)
      const stats = experimentStats(configs, parameters)
      if (!stats.stationCount) return '当前台账没有可签发的教具配置。'
      if (mode === 'ready-only' && !stats.usableCount) return '没有可用校量的配置，无法按已核清范围发布。'
      const signature = {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        note: note.trim(),
        mode,
        stationCount: stats.stationCount,
        usableCount: stats.usableCount,
        pendingCount: stats.pendingCount,
        incompleteCount: stats.incompleteCount,
        coverage: stats.coverage,
        parameters: { ...parameters },
        configs: structuredClone(configs),
        receipts: structuredClone(current.receipts),
      }
      return commit({ ...current, signatures: [signature, ...current.signatures] })
    },
  }
}

export const workspace = createWorkspace()
