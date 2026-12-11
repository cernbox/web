import SharedWithOthers from '../../../../src/views/shares/SharedWithOthers.vue'
import { useResourcesViewDefaults } from '../../../../src/composables'
import { useResourcesViewDefaultsMock } from '../../../../tests/mocks/useResourcesViewDefaultsMock'
import { Ref, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { defaultStubs, RouteLocation } from '@ownclouders/web-test-helpers'
import { mock, mockDeep } from 'vitest-mock-extended'
import { IncomingShareResource, SpaceResource, UiError } from '@ownclouders/web-client'
import { defaultPlugins, mount, defaultComponentMocks } from '@ownclouders/web-test-helpers'
import { ShareTypes } from '@ownclouders/web-client'
import { useSortMock } from '../../../mocks/useSortMock'
import { ItemFilter, QueryValue, ResourceTable, useRouteQuery, useSort } from '@ownclouders/web-pkg'
import { Task } from 'vue-concurrency'

vi.mock('../../../../src/composables', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useResourcesViewDefaults: vi.fn()
}))
vi.mock('@ownclouders/web-pkg', async (importOriginal) => ({
  ...(await importOriginal<any>()),
  useSort: vi.fn().mockImplementation(() => useSortMock()),
  useRouteQuery: vi.fn(),
  useFileActions: vi.fn()
}))

describe('SharedWithOthers view', () => {
  it('appBar always present', () => {
    const { wrapper } = getMountedWrapper()
    expect(wrapper.find('app-bar-stub').exists()).toBeTruthy()
  })
  it('sideBar always present', () => {
    const { wrapper } = getMountedWrapper()
    expect(wrapper.find('file-side-bar-stub').exists()).toBeTruthy()
  })
  describe('different files view states', () => {
    it('shows the loading spinner during loading', () => {
      const { wrapper } = getMountedWrapper({ loading: true })
      expect(wrapper.find('oc-spinner-stub').exists()).toBeTruthy()
    })
    it('shows the no-content-message after loading', () => {
      const { wrapper } = getMountedWrapper()
      expect(wrapper.find('oc-spinner-stub').exists()).toBeFalsy()
      expect(wrapper.find('.no-content-message').exists()).toBeTruthy()
    })
    it('shows the files table when files are available', () => {
      const mockedFiles = [
        mockDeep<IncomingShareResource>({ shareTypes: [ShareTypes.user.value] }),
        mockDeep<IncomingShareResource>({ shareTypes: [ShareTypes.user.value] })
      ]
      const { wrapper } = getMountedWrapper({ files: mockedFiles })
      expect(wrapper.find('.no-content-message').exists()).toBeFalsy()
      expect(wrapper.find('resource-table-stub').exists()).toBeTruthy()
      expect(
        wrapper.findComponent<typeof ResourceTable>('resource-table-stub').props().resources.length
      ).toEqual(mockedFiles.length)
    })
  })
  describe('filter', () => {
    describe('share type', () => {
      it('shows filter if multiple share types are present', () => {
        const { wrapper } = getMountedWrapper({
          files: [
            mock<IncomingShareResource>({ shareTypes: [ShareTypes.user.value] }),
            mock<IncomingShareResource>({ shareTypes: [ShareTypes.group.value] })
          ]
        })
        expect(wrapper.find('.share-type-filter').exists()).toBeTruthy()
      })
      it('does not show filter if only one share type is present', () => {
        const { wrapper } = getMountedWrapper({
          files: [mock<IncomingShareResource>({ shareTypes: [ShareTypes.user.value] })]
        })
        expect(wrapper.find('.share-type-filter').exists()).toBeFalsy()
      })
    })
    describe('space', () => {
      const personalSpace = mock<SpaceResource>({
        id: 'personal-id',
        driveType: 'personal',
        name: 'Personal',
        isOwner: () => true
      })
      const projectSpace = mock<SpaceResource>({
        id: 'project-id',
        driveType: 'project',
        name: 'Project',
        canShare: () => true
      })
      const notManagedProjectSpace = mock<SpaceResource>({
        id: 'not-managed-project-id',
        driveType: 'project',
        name: 'Not managed project',
        canShare: () => false
      })
      const mountPoint = mock<SpaceResource>({ id: 'mountpoint-id', driveType: 'mountpoint' })

      it('offers the personal space first, followed by the project spaces the user can share in', () => {
        const { wrapper } = getMountedWrapper({
          spaces: [projectSpace, mountPoint, personalSpace, notManagedProjectSpace]
        })
        const items = wrapper.findComponent<typeof ItemFilter>('.space-filter').props('items')
        expect(items).toEqual([personalSpace, projectSpace])
      })
      it('preselects the personal space when no space is selected', () => {
        const { routeQueries } = getMountedWrapper({ spaces: [personalSpace, projectSpace] })
        expect(routeQueries.q_space.value).toEqual(personalSpace.id)
      })
      it('reloads the shares when the selected space changes', async () => {
        const { routeQueries, loadResourcesTask } = getMountedWrapper({
          spaces: [personalSpace, projectSpace],
          query: { q_space: personalSpace.id }
        })
        await flushPromises()
        expect(loadResourcesTask.perform).toHaveBeenCalledTimes(1)

        routeQueries.q_space.value = projectSpace.id
        await flushPromises()
        expect(loadResourcesTask.perform).toHaveBeenCalledTimes(2)
      })
      it('shows a message for the selected space when it has no shares', () => {
        const { wrapper } = getMountedWrapper({ query: { q_space: projectSpace.id } })
        expect(wrapper.find('.no-content-message').text()).toContain(
          'This space has no resources shared with other people'
        )
      })
      it('shows the not found message when the backend refuses the selected space', async () => {
        const { wrapper } = getMountedWrapper({
          query: { q_space: projectSpace.id },
          loadError: new UiError()
        })
        await flushPromises()
        expect(wrapper.find('.files-not-found').exists()).toBeTruthy()
        expect(wrapper.find('.no-content-message').exists()).toBeFalsy()
        expect(wrapper.find('resource-table-stub').exists()).toBeFalsy()
      })
    })
  })
})

function getMountedWrapper({
  mocks = {},
  files = [],
  loading = false,
  spaces = [],
  query = {},
  loadError
}: {
  mocks?: Record<string, unknown>
  files?: IncomingShareResource[]
  loading?: boolean
  spaces?: SpaceResource[]
  query?: Record<string, string>
  loadError?: Error
} = {}) {
  const loadResourcesTask = mockDeep<Task<any, any>>({ isRunning: false })
  if (loadError) {
    loadResourcesTask.perform.mockRejectedValue(loadError)
  } else {
    loadResourcesTask.perform.mockResolvedValue(undefined)
  }
  vi.mocked(useResourcesViewDefaults).mockImplementation(() =>
    useResourcesViewDefaultsMock({
      storeItems: ref(files),
      areResourcesLoading: ref(loading),
      loadResourcesTask
    })
  )
  vi.mocked(useSort).mockImplementation((options) => useSortMock({ items: ref(options.items) }))

  const routeQueries: Record<string, Ref<QueryValue>> = {}
  vi.mocked(useRouteQuery).mockImplementation(
    (name) => (routeQueries[name] ??= ref<QueryValue>(query[name]))
  )
  const defaultMocks = {
    ...defaultComponentMocks({
      currentRoute: mock<RouteLocation>({ name: 'files-shares-with-others' })
    }),
    ...(mocks && mocks)
  }

  return {
    mocks: defaultMocks,
    routeQueries,
    loadResourcesTask,
    wrapper: mount(SharedWithOthers, {
      global: {
        plugins: [...defaultPlugins({ piniaOptions: { spacesState: { spaces } } })],
        mocks: defaultMocks,
        provide: defaultMocks,
        stubs: { ...defaultStubs, ItemFilter: true }
      }
    })
  }
}
