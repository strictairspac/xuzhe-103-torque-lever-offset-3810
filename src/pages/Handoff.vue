<script setup lang="ts">
import { computed, ref } from 'vue'
import { controls, scenarios } from '../domain/controls'
import { batches, experimentStats, mergeReceipts, receiptsOfBatch } from '../domain/receipts'
import { exportExperiment } from '../core/exports'
import { meta, numberLabel as format, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ExperimentSheet from '../components/ExperimentSheet.vue'
import FieldInput from '../components/FieldInput.vue'
import MetricsStrip from '../components/MetricsStrip.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const note = ref('')
const error = ref('')
const info = ref('')

const configs = computed(() => mergeReceipts(app.state.receipts))
const stats = computed(() => experimentStats(configs.value, values.value))
const pending = computed(() => configs.value.filter(config => config.status === 'pending'))
const incomplete = computed(() => configs.value.filter(config => config.status === 'incomplete'))
const ledger = computed(() => batches.map(batch => ({
  ...batch,
  total: receiptsOfBatch(batch.code).length,
  received: app.state.receipts.filter(receipt => receipt.batch === batch.code).length,
})))
const latest = computed(() => app.state.signatures[0])

function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function receive(code: 'A' | 'B') {
  const before = app.state.receipts.length
  const result = workspace.receive(code)
  if (result) error.value = result
  else {
    error.value = ''
    const added = app.state.receipts.length - before
    info.value = added
      ? `${code === 'A' ? '甲' : '乙'}批回执已接收 ${added} 条；工位与计数按当前台账重算。`
      : `${code === 'A' ? '甲' : '乙'}批回执已在此前接收，本次无新增；教具数、可用数与待核数保持不变。`
  }
}
function sign(mode: 'ready-only' | 'hold') {
  const result = workspace.signExperiment(mode, values.value, note.value)
  if (result) error.value = result
  else { error.value = ''; note.value = ''; info.value = mode === 'ready-only' ? '已按已核清配置签发，争议工位保留待核。' : '已暂缓发布并在实验单上留痕。' }
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="合并两批装配回执，生成可签发的实验单页面；同工位冲突只进待核。" />

    <section class="panel">
      <div class="actions"><h2>回执接收</h2>
        <StatusPill tone="neutral">共 {{ app.state.receipts.length }} / 8 条</StatusPill></div>
      <div class="overview-grid">
        <div>
          <p v-for="batch in ledger" :key="batch.code" class="ledger-row">
            <strong>{{ batch.label }}</strong>（{{ batch.description }}）：已收 {{ batch.received }} / {{ batch.total }} 条
            <AppButton class="small-button" :aria-label="'接收' + batch.label" @click="receive(batch.code)">
              {{ batch.received < batch.total ? '接收' + batch.label : '重试接收' + batch.label }}
            </AppButton>
          </p>
        </div>
        <small>甲批登记基准力臂与延长柄中心距，乙批补安装角。同一教具的读数分散两批，合成后才形成完整配置。重试接收同一批回执以指纹判重。</small>
      </div>
      <p v-if="info" class="feedback" style="color: var(--good)" role="status">{{ info }}</p>
      <p v-if="error" class="feedback" role="alert">{{ error }}</p>
    </section>

    <section class="panel" style="margin-top: 20px">
      <h2>校量参数</h2>
      <div class="scenarios" aria-label="刻度方案">
        <button v-for="(scenario, index) in scenarios" :key="scenario.name" type="button" class="scenario"
          :aria-pressed="scenarioIndex === index" :data-testid="'sheet-preset-' + index" @click="choose(index)">
          <strong>{{ scenario.name }}</strong><small>{{ scenario.description }}</small>
        </button>
      </div>
      <div class="form-grid compact">
        <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
          @change="values[field.key] = $event" />
      </div>
    </section>

    <section class="panel" style="margin-top: 20px" data-testid="experiment-sheet">
      <div class="actions"><h2>实验单 · {{ configs.length }} 个工位</h2>
        <StatusPill tone="good">{{ stats.usableCount }} 可用</StatusPill>
        <StatusPill tone="warn">{{ stats.pendingCount }} 待核</StatusPill>
        <StatusPill tone="neutral">{{ stats.incompleteCount }} 资料不全</StatusPill>
      </div>
      <MetricsStrip :metrics="[
        { label: '教具数', value: `${stats.stationCount}`, detail: '按工位归并原始回执' },
        { label: '可用校量', value: `${stats.usableCount}`, detail: '已核清且未超刻度上限' },
        { label: '待核冲突', value: `${stats.pendingCount}`, detail: '同工位数值矛盾，不参与校量' },
        { label: '来源覆盖', value: `${stats.coverage.sourcedFields} / ${stats.coverage.totalFields}`, detail: `甲批 ${stats.coverage.byBatch.A} 字段 · 乙批 ${stats.coverage.byBatch.B} 字段` },
      ]" />
      <ExperimentSheet :configs="configs" :parameters="values" />
      <div v-if="pending.length" class="pending-panel">
        <h3>待核冲突</h3>
        <ol>
          <li v-for="config in pending" :key="config.station">
            工位 {{ config.station }} {{ config.name }}：
            <span v-for="field in config.fields.filter(row => row.conflict)" :key="field.key">
              {{ field.label }}出现
              <span v-for="source in field.sources" :key="source.receiptId">{{ source.batchLabel }} {{ source.receiptId }} = {{ format(source.value) }}；</span>
            </span>
            不参与校量，原始回执保留在台账。
          </li>
        </ol>
      </div>
      <div v-if="incomplete.length" class="pending-panel">
        <h3>资料不全</h3>
        <p v-for="config in incomplete" :key="config.station">工位 {{ config.station }} {{ config.name }}：缺{{ config.fields.filter(field => field.missing).map(field => field.label).join('、') }}，未计入可用数。</p>
      </div>
    </section>

    <section class="panel" style="margin-top: 20px">
      <div class="actions"><h2>签发</h2><StatusPill :tone="latest ? 'good' : 'neutral'">{{ latest ? '已有实验单签发' : '待签发' }}</StatusPill></div>
      <label class="field"><span>复核说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'"
        placeholder="例如：发布已核清的 2 个工位，103-3 基准力臂争议待核，不参与校量。" /></label>
      <div class="actions action-row">
        <AppButton primary :disabled="app.state.role !== 'reviewer' || !stats.usableCount" @click="sign('ready-only')">发布已核清配置（争议工位待核）</AppButton>
        <AppButton :disabled="app.state.role !== 'reviewer'" @click="sign('hold')">暂缓整单发布（实验单留痕）</AppButton>
      </div>
      <p v-if="app.state.role !== 'reviewer'" class="muted">请切换到复核员签发实验单。</p>
      <ol v-if="app.state.signatures.length" class="inline-list" style="margin-top: 16px">
        <li v-for="signature in app.state.signatures" :key="signature.id">
          {{ signature.mode === 'ready-only' ? '按已核清范围发布' : '暂缓整单发布' }} ·
          教具 {{ signature.stationCount }} · 可用 {{ signature.usableCount }} · 待核 {{ signature.pendingCount }} ·
          来源覆盖 {{ signature.coverage.sourcedFields }}/{{ signature.coverage.totalFields }} ·
          {{ rowTime(signature.at) }}
          <AppButton class="small-button" @click="exportExperiment(signature)">导出实验单</AppButton>
          <br /><small>{{ signature.note }}</small>
        </li>
      </ol>
    </section>
  </main>
</template>
