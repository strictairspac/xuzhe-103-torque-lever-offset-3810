<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { mergeReceipts } from '../domain/receipts'
import { useWorkspace, workspace } from '../store'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const excluded = ref<string[]>([])
const error = ref('')
const run = computed(() => app.state.runs[0])
const configs = computed(() => mergeReceipts(app.state.receipts))
const calibratable = computed(() => configs.value.filter(config => config.status === 'ready'))
const blocked = computed(() => configs.value.filter(config => config.status !== 'ready'))
function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function toggle(station: string) {
  excluded.value = excluded.value.includes(station) ? excluded.value.filter(value => value !== station) : [...excluded.value, station]
}
function submit() {
  const selected = calibratable.value.filter(config => !excluded.value.includes(config.station)).map(config => config.station)
  error.value = workspace.run(values.value, scenarios[scenarioIndex.value].name, selected)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择方案与已核清配置，生成可复核的设定刻度。" />
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <div class="form-grid compact">
          <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <fieldset class="checklist"><legend>输入记录（仅已核清配置可参与校量）</legend>
          <label v-for="config in calibratable" :key="config.station"><input type="checkbox" :checked="!excluded.includes(config.station)" @change="toggle(config.station)" />{{ config.name }} · {{ config.station }}</label>
          <small v-if="!calibratable.length">尚无完整配置，请到{{ meta.modules[3] }}接收甲、乙两批回执。</small>
        </fieldset>
        <p v-if="blocked.length" class="muted">未参与校量：{{ blocked.map(config => config.station + ' ' + config.name).join('、') }}（待核冲突或资料不全）。</p>
        <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader' || !calibratable.length">{{ meta.action }}</AppButton>
          <RouterLink v-if="app.state.runs.length >= 2" class="app-link" to="/compare">{{ meta.modules[4] }}</RouterLink>
          <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
      </form>
      <ResultPanel v-if="run" :result="run.result" />
      <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
    </div>
  </main>
</template>
