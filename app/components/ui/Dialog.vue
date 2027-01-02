<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    title: string;
    open?: boolean;
    busy?: boolean;
    floating?: boolean;
  }>(),
  { open: true }
);

const emit = defineEmits<{ close: [] }>();
const element = useTemplateRef('element');
const startedOutside = ref(false);

function requestClose() {
  if (!props.busy) emit('close');
}

function cancel(event: Event) {
  if (event.defaultPrevented || !event.cancelable) return;
  event.preventDefault();
  requestClose();
}

// Браузер может закрыть окно без возможности отменить повторный Esc.
function nativeClose() {
  if (!props.open || !element.value || element.value.open) return;
  element.value.showModal();
  requestClose();
}

function outside(event: MouseEvent) {
  if (!element.value || event.target !== element.value) return false;
  const { left, right, top, bottom } = element.value.getBoundingClientRect();
  return (
    event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom
  );
}

watchPostEffect(() => {
  if (props.open) element.value?.showModal();
  else element.value?.close();
});

onBeforeUnmount(() => element.value?.close());

defineExpose({ element });
</script>

<template>
  <dialog
    ref="element"
    :aria-label="title"
    class="ui-dialog m-auto overscroll-contain backdrop:bg-black/50"
    @cancel.self="cancel"
    @close.self="nativeClose"
    @pointerdown.capture="startedOutside = outside($event)"
    @click.self="startedOutside && outside($event) && requestClose()"
  >
    <header
      :class="
        floating
          ? 'absolute top-3 right-3 z-10'
          : 'sticky top-0 z-[1100] flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 bg-inherit px-6 py-3 dark:border-neutral-700'
      "
    >
      <slot v-if="!floating" name="header">
        <h2 class="font-raleway text-xl font-semibold">{{ title }}</h2>
      </slot>

      <button
        type="button"
        class="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg disabled:cursor-default disabled:opacity-50"
        :class="
          floating
            ? 'bg-white text-slate-800 shadow hover:bg-sky-100'
            : '-mr-3 hover:bg-neutral-100 dark:hover:bg-neutral-700'
        "
        title="Закрыть (Esc)"
        aria-label="Закрыть"
        :disabled="busy"
        @click="requestClose"
      >
        <SiteIcon name="x-mark" />
      </button>
    </header>

    <slot />
  </dialog>
</template>

<style>
html:has(.ui-dialog[open]) {
  overflow: hidden;
}
</style>
