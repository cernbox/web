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
  const isSpaceSelected = computed(() => !!queryItemAsString(unref(selectedSpaceQuery)))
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

  // When the page is opened without a space selected, preselect the personal space. Clearing the
  // filter shows everything the user shared no matter the space, as this page always did. Keeping
  // 'Personal' as an additional option instead of making it the same as "no filter" shows which space is
  // being filtered and gives the user both views
  if (!queryItemAsString(unref(selectedSpaceQuery)) && spacesStore.personalSpace) {
    selectedSpaceQuery.value = spacesStore.personalSpace.id
  }

  return {
    spacesOptions,
    isSpaceSelected,
    isSpaceRefused,
    initialSpaceId,
    loadShares,
    reloadShares
  }
}
