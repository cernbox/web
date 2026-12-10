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
          class="shared-via-link-filters oc-flex oc-flex-between oc-flex-wrap oc-flex-bottom oc-mx-m oc-mb-m"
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
          </div>
        </div>
        <not-found-message v-if="isSpaceRefused" class="files-not-found" />
        <no-content-message
          v-else-if="isEmpty"
          id="files-shared-via-link-empty"
          class="files-empty"
          icon="link"
        >
          <template #message>
            <span v-if="isSpaceSelected" v-text="$gettext('This space has no public shares.')" />
            <span v-else v-translate> You have not shared any resource via link.</span>
          </template>
        </no-content-message>
        <resource-table
          v-else
          v-model:selected-ids="selectedResourcesIds"
          :is-side-bar-open="isSideBarOpen"
          :fields-displayed="['name', 'sdate']"
          :are-paths-displayed="true"
          :resources="paginatedResources"
          :header-position="fileListHeaderY"
          :sort-by="sortBy"
          :sort-dir="sortDir"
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
            <list-info v-if="paginatedResources.length > 0" class="oc-width-1-1 oc-my-s" />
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
  FileSideBar,
  useConfigStore,
  useFileActions,
  useLoadPreview,
  useResourcesStore
} from '@ownclouders/web-pkg'
import { AppLoadingSpinner } from '@ownclouders/web-pkg'
import { NoContentMessage, NotFoundMessage } from '@ownclouders/web-pkg'
import { AppBar } from '@ownclouders/web-pkg'
import { ItemFilter } from '@ownclouders/web-pkg'
import ListInfo from '../../components/FilesList/ListInfo.vue'
import { ContextActions } from '@ownclouders/web-pkg'
import FilesViewWrapper from '../../components/FilesViewWrapper.vue'
import { ResourceTable } from '@ownclouders/web-pkg'
import { Pagination } from '@ownclouders/web-pkg'

import { useResourcesViewDefaults, useSharesSpaceFilter } from '../../composables'
import { defineComponent, unref } from 'vue'
import { useGetMatchingSpace } from '@ownclouders/web-pkg'
import SharesNavigation from '../../../src/components/AppBar/SharesNavigation.vue'
import { storeToRefs } from 'pinia'
import { OutgoingShareResource } from '@ownclouders/web-client'

export default defineComponent({
  components: {
    SharesNavigation,
    FilesViewWrapper,
    AppBar,
    ResourceTable,
    AppLoadingSpinner,
    NoContentMessage,
    NotFoundMessage,
    ListInfo,
    Pagination,
    ContextActions,
    FileSideBar,
    ItemFilter
  },

  setup() {
    const { getMatchingSpace } = useGetMatchingSpace()
    const configStore = useConfigStore()
    const { options: configOptions } = storeToRefs(configStore)

    const resourcesStore = useResourcesStore()
    const { totalResourcesCount } = storeToRefs(resourcesStore)

    const resourcesViewDefaults = useResourcesViewDefaults<OutgoingShareResource, any, any[]>()
    const { loadResourcesTask, selectedResourcesIds, paginatedResources, viewMode } =
      resourcesViewDefaults
    const { loadPreview } = useLoadPreview(viewMode)

    const {
      spacesOptions,
      isSpaceSelected,
      isSpaceRefused,
      initialSpaceId,
      loadShares,
      reloadShares
    } = useSharesSpaceFilter({ loadResourcesTask })

    resourcesStore.$onAction((action) => {
      if (action.name !== 'updateResourceField') {
        return
      }

      if (selectedResourcesIds.value.length !== 1) return
      const id = selectedResourcesIds.value[0]

      const match = unref(paginatedResources).find((r) => {
        return r.id === id
      })
      if (!match) return

      reloadShares()

      const matchedNewResource = unref(paginatedResources).find((r) => r.fileId === match.fileId)
      if (!matchedNewResource) return

      selectedResourcesIds.value = [matchedNewResource.id]
    })

    return {
      ...useFileActions(),
      ...resourcesViewDefaults,
      configOptions,
      getMatchingSpace,
      totalResourcesCount,
      loadPreview,
      spacesOptions,
      isSpaceSelected,
      isSpaceRefused,
      initialSpaceId,
      loadShares
    }
  },

  computed: {
    helpersEnabled() {
      return this.configOptions.contextHelpers
    },

    isEmpty() {
      return this.paginatedResources.length < 1
    }
  },

  async created() {
    await this.loadShares(this.initialSpaceId)
    this.scrollToResourceFromRoute(this.paginatedResources, 'files-app-bar')
  }
})
</script>
