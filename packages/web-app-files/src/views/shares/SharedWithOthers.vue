<template>
  <div class="oc-flex">
    <files-view-wrapper>
      <app-bar :is-side-bar-open="isSideBarOpen">
        <template #navigation>
          <SharesNavigation />
        </template>
      </app-bar>
      <app-loading-spinner v-if="areResourcesLoading" />
      <template v-else>
        <div
          class="shared-with-others-filters oc-flex oc-flex-between oc-flex-wrap oc-flex-bottom oc-mx-m oc-mb-m"
        >
          <div class="oc-flex oc-flex-wrap">
            <div class="oc-mr-m oc-flex oc-flex-middle">
              <oc-icon name="filter-2" class="oc-mr-xs" />
              <span v-text="$gettext('Filter:')" />
            </div>
            <item-filter
              :allow-multiple="false"
              :clearable="false"
              :filter-label="$gettext('Space')"
              :filterable-attributes="['name']"
              :items="spacesOptions"
              :option-filter-label="$gettext('Filter space')"
              :show-option-filter="true"
              id-attribute="id"
              class="space-filter oc-ml-s"
              display-name-attribute="name"
              filter-name="space"
            >
              <template #item="{ item }">
                <span class="oc-ml-s" v-text="item.name" />
              </template>
            </item-filter>
            <item-filter
              v-if="shareTypes.length > 1"
              :allow-multiple="true"
              :filter-label="$gettext('Share Type')"
              :filterable-attributes="['label']"
              :items="shareTypes"
              :option-filter-label="$gettext('Filter share types')"
              :show-option-filter="true"
              id-attribute="key"
              class="share-type-filter oc-mx-s"
              display-name-attribute="label"
              filter-name="shareType"
            >
              <template #item="{ item }">
                <span class="oc-ml-s" v-text="item.label" />
              </template>
            </item-filter>
          </div>
        </div>
        <not-found-message v-if="isSpaceRefused" class="files-not-found" />
        <no-content-message
          v-else-if="isEmpty"
          id="files-shared-with-others-empty"
          class="files-empty"
          icon="reply"
        >
          <template #message>
            <span v-if="isSpaceSelected" v-text="$gettext('There are no shares in this space')" />
            <span v-else v-translate> You have not shared any resources with other people. </span>
          </template>
        </no-content-message>
        <resource-table
          v-else
          v-model:selected-ids="selectedResourcesIds"
          :is-side-bar-open="isSideBarOpen"
          :fields-displayed="['name', 'sharedWith', 'sdate']"
          :are-paths-displayed="true"
          :resources="paginatedItems"
          :header-position="fileListHeaderY"
          :sort-by="sortBy"
          :sort-dir="sortDir"
          :grouping-settings="groupingSettings"
          @file-click="triggerDefaultAction"
          @item-visible="loadPreview({ space: getMatchingSpace($event), resource: $event })"
          @sort="handleSort"
        >
          <template #contextMenu="{ resource }">
            <context-actions
              v-if="isResourceInSelection(resource)"
              :action-options="{ space: getMatchingSpace(resource), resources: selectedResources }"
            />
          </template>
          <template #footer>
            <pagination :pages="paginationPages" :current-page="paginationPage" />
            <list-info v-if="filteredItems.length > 0" class="oc-width-1-1 oc-my-s" />
          </template>
        </resource-table>
      </template>
    </files-view-wrapper>
    <file-side-bar
      :is-open="isSideBarOpen"
      :active-panel="sideBarActivePanel"
      :space="selectedResourceSpace"
    />
  </div>
</template>

<script lang="ts">
import {
  queryItemAsString,
  useAppsStore,
  useCapabilityStore,
  useConfigStore,
  useFileActions,
  useLoadPreview,
  usePagination,
  useResourcesStore,
  useRouteQuery,
  useSort
} from '@ownclouders/web-pkg'
import { ItemFilter } from '@ownclouders/web-pkg'
import { uniq } from 'lodash-es'

import { FileSideBar, ResourceTable } from '@ownclouders/web-pkg'
import { AppLoadingSpinner } from '@ownclouders/web-pkg'
import { NoContentMessage, NotFoundMessage } from '@ownclouders/web-pkg'
import { AppBar } from '@ownclouders/web-pkg'
import ListInfo from '../../components/FilesList/ListInfo.vue'
import { Pagination } from '@ownclouders/web-pkg'
import { ContextActions } from '@ownclouders/web-pkg'
import FilesViewWrapper from '../../components/FilesViewWrapper.vue'

import { useResourcesViewDefaults, useSharesSpaceFilter } from '../../composables'
import { defineComponent, computed, unref, watch } from 'vue'
import { useGroupingSettings } from '@ownclouders/web-pkg'
import { useGetMatchingSpace } from '@ownclouders/web-pkg'
import SharesNavigation from '../../components/AppBar/SharesNavigation.vue'
import { OutgoingShareResource, ShareTypes } from '@ownclouders/web-client'
import { storeToRefs } from 'pinia'
import { useGettext } from 'vue3-gettext'

export default defineComponent({
  components: {
    SharesNavigation,
    FilesViewWrapper,
    AppBar,
    FileSideBar,
    ResourceTable,
    AppLoadingSpinner,
    NoContentMessage,
    NotFoundMessage,
    ListInfo,
    Pagination,
    ContextActions,
    ItemFilter
  },

  setup() {
    const capabilityStore = useCapabilityStore()
    const { getMatchingSpace } = useGetMatchingSpace()
    const configStore = useConfigStore()
    const appsStore = useAppsStore()
    const { options: configOptions } = storeToRefs(configStore)
    const { $gettext } = useGettext()

    const resourcesStore = useResourcesStore()

    const resourcesViewDefaults = useResourcesViewDefaults<OutgoingShareResource, any, any[]>()
    const { storeItems, sortFields, loadResourcesTask, selectedResourcesIds, viewMode } =
      resourcesViewDefaults
    const { loadPreview } = useLoadPreview(viewMode)

    const shareTypes = computed(() => {
      const uniqueShareTypes = uniq(unref(storeItems).flatMap((i) => i.shareTypes))

      const ocmAvailable = appsStore.appIds.includes('open-cloud-mesh')
      if (ocmAvailable && !uniqueShareTypes.includes(ShareTypes.remote.value)) {
        uniqueShareTypes.push(ShareTypes.remote.value)
      }

      return ShareTypes.getByValues(uniqueShareTypes).map((shareType) => {
        return {
          key: shareType.key,
          value: shareType.value,
          label: $gettext(shareType.label)
        }
      })
    })
    const {
      spacesOptions,
      isSpaceSelected,
      isSpaceRefused,
      initialSpaceId,
      loadShares,
      reloadShares
    } = useSharesSpaceFilter({ loadResourcesTask })

    const selectedShareTypesQuery = useRouteQuery('q_shareType')

    const filteredItems = computed(() => {
      const selectedShareTypes = queryItemAsString(unref(selectedShareTypesQuery))?.split('+')
      if (!selectedShareTypes || selectedShareTypes.length === 0) {
        return unref(storeItems)
      }
      return unref(storeItems).filter((item) => {
        return ShareTypes.getByKeys(selectedShareTypes)
          .map(({ value }) => value)
          .some((t) => item.shareTypes.includes(t))
      })
    })

    const {
      sortBy,
      sortDir,
      items: sortedItems,
      handleSort
    } = useSort({
      items: filteredItems,
      fields: sortFields
    })

    const {
      items: paginatedItems,
      total: paginationPages,
      page: paginationPage
    } = usePagination({ items: sortedItems, perPageStoragePrefix: 'files' })

    const pageQuery = useRouteQuery('page')
    watch(selectedShareTypesQuery, () => {
      if (unref(paginationPage) > unref(paginationPages)) {
        pageQuery.value = '1'
      }
    })

    resourcesStore.$onAction((action) => {
      if (action.name !== 'updateResourceField') {
        return
      }

      if (selectedResourcesIds.value.length !== 1) return
      const id = selectedResourcesIds.value[0]

      const match = unref(storeItems).find((r) => {
        return r.id === id
      })
      if (!match) return

      reloadShares()

      const matchedNewResource = unref(storeItems).find((r) => r.fileId === match.fileId)
      if (!matchedNewResource) return

      selectedResourcesIds.value = [matchedNewResource.id]
    })

    return {
      ...useFileActions(),
      ...resourcesViewDefaults,
      configStore,
      configOptions,
      capabilityStore,
      filteredItems,
      shareTypes,
      getMatchingSpace,
      loadPreview,
      spacesOptions,
      isSpaceSelected,
      isSpaceRefused,
      initialSpaceId,
      loadShares,
      sortBy,
      sortDir,
      handleSort,
      sortedItems,
      paginatedItems,
      paginationPages,
      paginationPage,

      // CERN
      ...useGroupingSettings({ sortBy, sortDir })
    }
  },

  computed: {
    isEmpty() {
      return this.filteredItems.length < 1
    }
  },

  async created() {
    await this.loadShares(this.initialSpaceId)
    this.scrollToResourceFromRoute(this.sortedItems, 'files-app-bar')
  }
})
</script>
