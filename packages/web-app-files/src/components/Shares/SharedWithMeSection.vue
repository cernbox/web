<template>
  <div>
    <h2 class="oc-px-m oc-py-s oc-invisible-sr">
      {{ title }}
      <span class="oc-text-medium">({{ items.length }})</span>
    </h2>

    <no-content-message
      v-if="!items.length"
      class="files-empty oc-flex-stretch"
      icon="share-forward"
    >
      <template #message>
        <span>{{ emptyMessage }}</span>
      </template>
    </no-content-message>
    <resource-table
      v-else
      v-model:selected-ids="selectedResourcesIds"
      :is-side-bar-open="isSideBarOpen"
      :fields-displayed="displayedFields"
      :resources="resourceItems"
      :are-resources-clickable="resourceClickable"
      :target-route-callback="resourceTargetRouteCallback"
      :header-position="fileListHeaderY"
      :sort-by="sortBy"
      :sort-dir="sortDir"
      @file-click="triggerDefaultAction"
      @item-visible="loadPreview({ space: getMatchingSpace($event), resource: $event })"
      @sort="sortHandler"
    >
      <template #syncEnabled="{ resource }">
        <div
          :key="resource.getDomSelector()"
          class="oc-text-nowrap oc-flex oc-flex-middle oc-flex-right oc-gap-s"
        >
          <oc-icon
            v-if="resource.shareRoles?.length"
            v-oc-tooltip="$gettext(resource.shareRoles[0].displayName)"
            :accessible-label="$gettext(resource.shareRoles[0].description)"
            :name="resource.shareRoles[0].icon"
            fill-type="line"
            size="small"
          />
          <oc-icon
            v-if="isExternalShare(resource)"
            v-oc-tooltip="ShareTypes.remote.label"
            :accessible-label="ShareTypes.remote.label"
            :name="ShareTypes.remote.icon"
            fill-type="line"
            size="small"
          />
          <!-- FIXME: temporary fix, not supported by clients yet -->
          <!-- <oc-icon -->
          <!--   v-if="resource.syncEnabled" -->
          <!--   v-oc-tooltip="$gettext('Synced with your devices')" -->
          <!--   :accessible-label="$gettext('Synced with your devices')" -->
          <!--   name="loop-right" -->
          <!--   class="sync-enabled" -->
          <!--   size="small" -->
          <!-- /> -->
        </div>
      </template>
      <template #contextMenu="{ resource }">
        <context-actions
          v-if="isResourceInSelection(resource)"
          :action-options="{ space: getMatchingSpace(resource), resources: selectedResources }"
        />
      </template>
      <template #quickActions="{ resource }">
        <oc-button
          v-oc-tooltip="hideShareAction.label({ space: null, resources: [resource] })"
          appearance="raw"
          :class="['oc-p-xs', hideShareAction.class]"
          @click.stop="hideShareAction.handler({ space: null, resources: [resource] })"
        >
          <oc-icon :name="resource.hidden ? 'eye' : 'eye-off'" fill-type="line" />
        </oc-button>
      </template>
      <template #footer>
        <div v-if="showMoreToggle && hasMore" class="oc-width-1-1 oc-text-center oc-mt">
          <oc-button
            id="files-shared-with-me-show-all"
            appearance="raw"
            gap-size="xsmall"
            size="small"
            :data-test-expand="(!showMore).toString()"
            @click="toggleShowMore"
          >
            {{ toggleMoreLabel }}
            <oc-icon :name="'arrow-' + (showMore ? 'up' : 'down') + '-s'" fill-type="line" />
          </oc-button>
        </div>
        <div v-else>
          <pagination :pages="paginationPages" :current-page="paginationPage" />
          <list-info class="oc-width-1-1 oc-my-s" />
        </div>
      </template>
    </resource-table>
  </div>
</template>

<script lang="ts" setup>
import {
  ResourceTable,
  useFileActions,
  useFileActionsToggleHideShare,
  useLoadPreview
} from '@ownclouders/web-pkg'
import { computed, unref, ref } from 'vue'
import { useResourcesViewDefaults } from '../../composables'
import { SortDir, useGetMatchingSpace } from '@ownclouders/web-pkg'
import { createLocationSpaces } from '@ownclouders/web-pkg'
import ListInfo from '../../components/FilesList/ListInfo.vue'
import { IncomingShareResource, ShareTypes } from '@ownclouders/web-client'
import { ContextActions } from '@ownclouders/web-pkg'
import { NoContentMessage } from '@ownclouders/web-pkg'
import { Pagination } from '@ownclouders/web-pkg'
import { useSelectedResources } from '@ownclouders/web-pkg'
import { RouteLocationNamedRaw } from 'vue-router'
import { CreateTargetRouteOptions } from '@ownclouders/web-pkg'
import { createFileRouteOptions } from '@ownclouders/web-pkg'
import { useGettext } from 'vue3-gettext'

type SortHandlerParams = {
  sortBy: string
  sortDir: SortDir
}

interface Props {
  title: string
  emptyMessage?: string
  items: IncomingShareResource[]
  sortBy?: string
  sortDir?: SortDir
  sortHandler: (params: SortHandlerParams) => void
  showMoreToggle?: boolean
  showMoreToggleCount?: number
  resourceClickable?: boolean
  isSideBarOpen?: boolean
  fileListHeaderY?: number
  paginationPages?: number | null
  paginationPage?: number | null
}
const {
  title,
  emptyMessage = '',
  items,
  sortBy = undefined,
  sortDir = undefined,
  sortHandler,
  showMoreToggle = false,
  showMoreToggleCount = 3,
  resourceClickable = true,
  isSideBarOpen = false,
  fileListHeaderY = 0,
  paginationPages: externalPaginationPages = null,
  paginationPage: externalPaginationPage = null
} = defineProps<Props>()

const { $gettext } = useGettext()
const { paginationPages: defaultPaginationPages, paginationPage: defaultPaginationPage } =
  useResourcesViewDefaults<IncomingShareResource, any, any[]>()

const paginationPages = computed(() => externalPaginationPages ?? unref(defaultPaginationPages))
const paginationPage = computed(() => externalPaginationPage ?? unref(defaultPaginationPage))
const { getMatchingSpace } = useGetMatchingSpace()
const { loadPreview } = useLoadPreview()
const showMore = ref(false)
const { selectedResourcesIds, isResourceInSelection, selectedResources } = useSelectedResources()

const { triggerDefaultAction } = useFileActions()
const { actions: hideShareActions } = useFileActionsToggleHideShare()
const hideShareAction = computed(() => unref(hideShareActions)[0])

const isExternalShare = (resource: IncomingShareResource) => {
  return resource.shareTypes.includes(ShareTypes.remote.value)
}

const resourceTargetRouteCallback = ({
  path,
  fileId,
  resource
}: CreateTargetRouteOptions): RouteLocationNamedRaw => {
  return createLocationSpaces(
    'files-spaces-generic',
    createFileRouteOptions(getMatchingSpace(resource), { path, fileId })
  )
}
const displayedFields = computed(() => {
  return ['name', 'syncEnabled', 'sharedBy', 'sdate', 'sharedWith']
})
const toggleMoreLabel = computed(() => {
  return unref(showMore) ? $gettext('Show less') : $gettext('Show more')
})
const hasMore = computed(() => {
  return items.length > showMoreToggleCount
})
const resourceItems = computed(() => {
  if (!showMoreToggle || unref(showMore)) {
    return items
  }
  return items.slice(0, showMoreToggleCount)
})
function toggleShowMore() {
  showMore.value = !unref(showMore)
}
</script>

<style lang="scss" scoped>
.oc-files-actions-hide-share-trigger:hover {
  background-color: var(--oc-color-background-secondary) !important;
}
</style>
