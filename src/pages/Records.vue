<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, numberLabel as format, rowTime } from '../core/workspace'
import { batches, mergeReceipts, receiptFields, statusLabel } from '../domain/receipts'
import { useWorkspace } from '../store'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const query = ref('')
const batch = ref('')
const configs = computed(() => mergeReceipts(app.state.receipts))
const receipts = computed(() => app.state.receipts.filter(receipt => {
  const term = query.value.trim()
  if (batch.value && receipt.batch !== batch.value) return false
  if (!term) return true
  return [receipt.receiptId, receipt.station, receipt.name, receipt.note, ...receiptFields.map(field => receipt[field.key] ?? '')]
    .some(value => String(value).includes(term))
}))
const visibleConfigs = computed(() => {
  const term = query.value.trim()
  if (!term) return configs.value
  return configs.value.filter(config => [config.station, config.name, ...config.fields.map(field => field.value ?? '')].some(value => String(value).includes(term)))
})
function valueText(raw: unknown) {
  return typeof raw === 'number' ? format(raw) : '—'
}
function mergedText(config: ReturnType<typeof mergeReceipts>[number], key: string) {
  const field = config.fields.find(row => row.key === key)
  if (!field) return '—'
  if (field.conflict) return field.sources.map(source => `${format(source.value)}（${source.batchLabel}）`).join(' / ')
  if (field.missing) return '未收到'
  return format(field.value as number)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[1]" hint="两批原始回执与合成配置并排核对；同工位冲突只标注，不覆盖原值。" />
    <section class="panel">
      <div class="filters">
        <label class="field"><span>搜索回执</span><input v-model="query" type="search" placeholder="回执号、工位、名称或字段值" /></label>
        <label class="field"><span>批次</span><select v-model="batch"><option value="">全部批次</option>
          <option v-for="item in batches" :key="item.code" :value="item.code">{{ item.label }}</option></select>
        </label>
        <small>已收 {{ app.state.receipts.length }} / 8 条原始回执</small>
      </div>
      <div class="table-scroll">
        <table aria-label="原始装配回执">
          <thead><tr><th scope="col">批次</th><th scope="col">回执号</th><th scope="col">工位</th><th scope="col">教具</th>
            <th v-for="field in receiptFields" :key="field.key" scope="col">{{ field.label }}</th><th scope="col">接收时间</th><th scope="col">备注</th></tr></thead>
          <tbody><tr v-for="receipt in receipts" :key="receipt.key">
            <th scope="row">{{ receipt.batchLabel }}</th><td>{{ receipt.receiptId }}</td><td>{{ receipt.station }}</td><td>{{ receipt.name }}</td>
            <td v-for="field in receiptFields" :key="field.key">{{ valueText(receipt[field.key]) }}</td>
            <td>{{ rowTime(receipt.receivedAt) }}</td><td class="source-cell">{{ receipt.note }}</td>
          </tr></tbody>
        </table>
      </div>
      <div v-if="!receipts.length" class="empty">没有符合条件的回执。请调整搜索或批次。</div>
    </section>

    <section class="panel" style="margin-top: 20px">
      <h2>合成配置</h2>
      <div class="table-scroll">
        <table aria-label="合成配置">
          <thead><tr><th scope="col">工位</th><th scope="col">教具</th><th scope="col">状态</th>
            <th v-for="field in receiptFields" :key="field.key" scope="col">{{ field.label }}</th><th scope="col">参与批次</th></tr></thead>
          <tbody><tr v-for="config in visibleConfigs" :key="config.station" :data-status="config.status">
            <th scope="row">{{ config.station }}</th><td>{{ config.name }}</td>
            <td><StatusPill :tone="config.status === 'ready' ? 'good' : 'warn'">{{ statusLabel(config.status) }}</StatusPill></td>
            <td v-for="field in receiptFields" :key="field.key" :class="{ conflict: config.fields.find(row => row.key === field.key)?.conflict }">
              {{ mergedText(config, field.key) }}
            </td>
            <td>{{ config.batches.join(' / ') }}</td>
          </tr></tbody>
        </table>
      </div>
      <p class="sheet-note">甲批提供基准力臂与延长柄中心距，乙批补安装角；冲突工位保留两批原值，只进入待核。</p>
    </section>
  </main>
</template>
