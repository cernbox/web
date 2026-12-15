import { computed, ref, unref, watch } from 'vue'
import { Task } from 'vue-concurrency'
import {
  queryItemAsString,
  useRouteQuery,
  useSpacesStore,
  useUserStore
} from '@ownclouders/web-pkg'
import { isProjectSpaceResource } from '@ownclouders/web-client'

export interface SharesSpaceFilterOptions {
  loadResourcesTask: Task<any, any[]>
}

export const useSharesSpaceFilter = ({ loadResourcesTask }: SharesSpaceFilterOptions) => {
  const spacesStore = useSpacesStore()
  const userStore = useUserStore()

  const spacesOptions = computed(() => {
    const { personalSpace, spaces } = spacesStore
    const projectSpaces = spaces.filter(
      (space) => isProjectSpaceResource(space) && space.canShare({ user: userStore.user })
    )

    return [...(personalSpace ? [personalSpace] : []), ...projectSpaces]
  })

  const selectedSpaceQuery = useRouteQuery('q_space')
  const isSpaceRefused = ref(false)

  let loadedSpaceId: string
  const loadShares = async (spaceId: string) => {
    loadedSpaceId = spaceId
    isSpaceRefused.value = false
    try {
      await loadResourcesTask.perform(spaceId)
    } catch {
      isSpaceRefused.value = true
    }
  }

  const reloadShares = () => loadResourcesTask.perform(loadedSpaceId)

  const pageQuery = useRouteQuery('page')
  watch(selectedSpaceQuery, (space) => {
    const spaceId = queryItemAsString(space)
    if (!spaceId && spacesStore.personalSpace) {
      selectedSpaceQuery.value = spacesStore.personalSpace.id
      return
    }
    pageQuery.value = '1'
    if (spaceId !== loadedSpaceId) {
      loadShares(spaceId)
    }
  })

  const initialSpaceId =
    queryItemAsString(unref(selectedSpaceQuery)) || spacesStore.personalSpace?.id

  // When the page is opened without a space selected, preselect the personal space.
  if (!queryItemAsString(unref(selectedSpaceQuery)) && spacesStore.personalSpace) {
    selectedSpaceQuery.value = spacesStore.personalSpace.id
  }

  return {
    spacesOptions,
    isSpaceRefused,
    initialSpaceId,
    loadShares,
    reloadShares
  }
}
