<script setup lang="ts">
import type { MergedConfig, MergedField, Parameters } from '../core/types'
import { calibrateConfig, receiptFields, statusLabel } from '../domain/receipts'
import { numberLabel as format } from '../core/workspace'

defineProps<{ configs: MergedConfig[]; parameters: Parameters }>()

function fieldText(field: MergedField) {
  if (field.conflict) return field.sources.map(source => `${format(source.value)}（${source.batchLabel} ${source.receiptId}）`).join(' / ')
  if (field.missing) return '未收到'
  return format(field.value as number)
}

function sourceText(field: MergedField) {
  if (!field.sources.length) return '—'
  return field.sources.map(source => `${source.batchLabel} ${source.receiptId}`).join('；')
}

function calibrationText(config: MergedConfig, parameters: Parameters) {
  const row = calibrateConfig(config, parameters)
  if (!row) return '不参与校量'
  if (row.setting === null) return '无可用设定'
  return `${format(row.setting)} N·m${row.over ? '（超上限）' : ''}`
}

function effectiveText(config: MergedConfig, parameters: Parameters) {
  const row = calibrateConfig(config, parameters)
  return row ? `${format(row.effective)} mm` : '—'
}
</script>

<template>
  <div class="table-scroll">
    <table aria-label="课堂实验单">
      <thead><tr>
        <th scope="col">工位</th><th scope="col">教具</th><th scope="col">状态</th>
        <th v-for="meta in receiptFields" :key="meta.key" scope="col">{{ meta.label }} <small>{{ meta.unit }}</small></th>
        <th scope="col">有效力臂</th><th scope="col">设定刻度</th><th scope="col">字段来源</th>
      </tr></thead>
      <tbody>
        <tr v-for="config in configs" :key="config.station" :data-status="config.status">
          <th scope="row">{{ config.station }}</th>
          <td>{{ config.name }}</td>
          <td><StatusPill :tone="config.status === 'ready' ? 'good' : 'warn'">{{ statusLabel(config.status) }}</StatusPill></td>
          <td v-for="field in config.fields" :key="field.key" :class="{ conflict: field.conflict }">{{ fieldText(field) }}</td>
          <td>{{ effectiveText(config, parameters) }}</td>
          <td>{{ calibrationText(config, parameters) }}</td>
          <td class="source-cell">
            <span v-for="field in config.fields" :key="field.key">{{ field.label }}：{{ sourceText(field) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <p class="sheet-note">表内数值来自回执原始台账；冲突行只标注两种读数，不择一覆盖。待核与资料不全配置不进入可用校量。</p>
</template>
