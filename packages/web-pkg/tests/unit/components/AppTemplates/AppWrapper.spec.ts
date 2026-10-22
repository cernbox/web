import { defineComponent, ref, Ref } from 'vue'
import { mock } from 'vitest-mock-extended'
import { Resource, SpaceResource } from '@ownclouders/web-client'
import {
  RouteLocation,
  defaultComponentMocks,
  defaultPlugins,
  flushPromises,
  shallowMount,
  useAppDefaultsMock
} from '@ownclouders/web-test-helpers'
import AppWrapper from '../../../../src/components/AppTemplates/AppWrapper.vue'
import { FileContext } from '../../../../src/composables/appDefaults'
import { useAppDefaults } from '../../../../src/composables/appDefaults/useAppDefaults'

vi.mock('../../../../src/composables/appDefaults/useAppDefaults')

const selectors = {
  loadingScreenStub: 'loading-screen-stub',
  errorScreenStub: 'error-screen-stub',
  wrappedApp: '.wrapped-app'
}

const applicationId = 'text-editor'

const selfLoadingApp = defineComponent({ props: {}, emits: ['update:resource'] })
const wrapperLoadedApp = defineComponent({ props: { resource: { type: Object } } })
const editorApp = defineComponent({
  props: { currentContent: { type: String }, url: { type: String } },
  emits: ['update:currentContent']
})

// AppWrapper is a <script setup> component, so its internal state is not part of the
// instance type. These are the only internals the error logging tests reach for.
type AppWrapperInternals = {
  loadingError: Error
  slotAttrs: {
    'onUpdate:currentContent': (value: unknown) => void
    onSave: () => Promise<void>
  }
}

const fileContext = mock<FileContext>({
  fileName: 'file.txt',
  space: mock<SpaceResource>({ id: 'space-id', driveType: 'personal' })
})

describe('AppWrapper', () => {
  describe('if no file context is present', () => {
    it('renders the loading screen instead of an app that loads its own resource', () => {
      const { wrapper } = getWrapper({ wrappedComponent: selfLoadingApp })

      expect(wrapper.find(selectors.loadingScreenStub).exists()).toBeTruthy()
      expect(wrapper.find(selectors.wrappedApp).exists()).toBeFalsy()
    })

    it('keeps rendering the loading screen and does not load the resource', async () => {
      const { wrapper, getFileInfo } = getWrapper({ wrappedComponent: wrapperLoadedApp })
      await flushPromises()

      expect(getFileInfo).not.toHaveBeenCalled()
      expect(wrapper.find(selectors.loadingScreenStub).exists()).toBeTruthy()
      expect(wrapper.find(selectors.errorScreenStub).exists()).toBeFalsy()
      expect(wrapper.find(selectors.wrappedApp).exists()).toBeFalsy()
    })
  })

  describe('if the file context becomes available', () => {
    it('renders an app that loads its own resource', async () => {
      const { wrapper, currentFileContext } = getWrapper({ wrappedComponent: selfLoadingApp })

      currentFileContext.value = fileContext
      await flushPromises()

      expect(wrapper.find(selectors.loadingScreenStub).exists()).toBeFalsy()
      expect(wrapper.find(selectors.wrappedApp).exists()).toBeTruthy()
    })

    it('loads the resource and renders the app', async () => {
      const { wrapper, currentFileContext, getFileInfo } = getWrapper({
        wrappedComponent: wrapperLoadedApp
      })

      currentFileContext.value = fileContext
      await flushPromises()

      expect(getFileInfo).toHaveBeenCalledTimes(1)
      expect(wrapper.find(selectors.loadingScreenStub).exists()).toBeFalsy()
      expect(wrapper.find(selectors.errorScreenStub).exists()).toBeFalsy()
      expect(wrapper.find(selectors.wrappedApp).exists()).toBeTruthy()
    })
  })

  describe('error logging', () => {
    let consoleErrorSpy: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
      consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    })

    afterEach(() => {
      consoleErrorSpy.mockRestore()
    })

    it('logs the message and status, not the error, when loading the app resource fails', async () => {
      const sensitiveError = Object.assign(new Error('Service unavailable'), {
        url: 'https://example.test/?token=secret'
      })
      const { wrapper, currentFileContext } = getWrapper({
        wrappedComponent: wrapperLoadedApp,
        getFileInfo: vi.fn().mockRejectedValue(sensitiveError)
      })

      currentFileContext.value = fileContext
      await flushPromises()

      expect((wrapper.vm as unknown as AppWrapperInternals).loadingError).toBe(sensitiveError)
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1)
      expect(consoleErrorSpy).toHaveBeenCalledWith('Failed to load app resource', {
        message: 'Service unavailable'
      })
      expect(consoleErrorSpy).not.toHaveBeenCalledWith(sensitiveError)
      expect(JSON.stringify(consoleErrorSpy.mock.calls)).not.toContain('secret')
    })

    it('logs the message and status, not the error, when loading the app file fails', async () => {
      const sensitiveError = Object.assign(new Error('Request failed with status code 403'), {
        config: { headers: { Authorization: 'Bearer secret-token' } },
        response: { status: 403, headers: { 'x-request-id': 'req-file' } }
      })
      const { currentFileContext } = getWrapper({
        wrappedComponent: editorApp,
        getFileContents: vi.fn().mockRejectedValue(sensitiveError)
      })

      currentFileContext.value = fileContext
      await flushPromises()

      expect(consoleErrorSpy).toHaveBeenCalledWith('Failed to load app file', {
        message: 'Request failed with status code 403',
        statusCode: 403,
        xReqId: 'req-file'
      })
      expect(consoleErrorSpy).not.toHaveBeenCalledWith(sensitiveError)
      expect(JSON.stringify(consoleErrorSpy.mock.calls)).not.toContain('secret')
    })

    it('logs the message and status, not the error, when saving the file fails', async () => {
      const sensitiveError = {
        statusCode: 500,
        response: { status: 500, data: { token: 'secret' } }
      }
      const { wrapper, currentFileContext } = getWrapper({
        wrappedComponent: editorApp,
        getFileContents: vi
          .fn()
          .mockResolvedValue({ body: 'initial', headers: { 'OC-ETag': 'etag-1' } }),
        putFileContents: vi.fn().mockRejectedValue(sensitiveError)
      })

      currentFileContext.value = fileContext
      await flushPromises()

      const { slotAttrs } = wrapper.vm as unknown as AppWrapperInternals
      slotAttrs['onUpdate:currentContent']('changed')
      await flushPromises()

      await slotAttrs.onSave()
      await flushPromises()

      expect(consoleErrorSpy).toHaveBeenCalledWith('Failed to save file', { statusCode: 500 })
      expect(consoleErrorSpy).not.toHaveBeenCalledWith(sensitiveError)
      expect(JSON.stringify(consoleErrorSpy.mock.calls)).not.toContain('secret')
    })
  })
})

function getWrapper({
  wrappedComponent,
  getFileInfo = vi
    .fn()
    .mockResolvedValue(
      mock<Resource>({ id: 'file-id', name: 'file.txt', extension: 'txt', permissions: 'RDNVW' })
    ),
  getFileContents,
  putFileContents
}: {
  wrappedComponent: ReturnType<typeof defineComponent>
  getFileInfo?: ReturnType<typeof useAppDefaults>['getFileInfo']
  getFileContents?: ReturnType<typeof useAppDefaults>['getFileContents']
  putFileContents?: ReturnType<typeof useAppDefaults>['putFileContents']
}) {
  const mocks = defaultComponentMocks({
    currentRoute: mock<RouteLocation>({
      name: applicationId,
      path: `/${applicationId}/personal/admin/file.txt`,
      params: { driveAliasAndItem: 'personal/admin/file.txt' },
      query: {}
    })
  })

  const currentFileContext: Ref<FileContext> = ref(null)
  vi.mocked(useAppDefaults).mockImplementation(() =>
    useAppDefaultsMock({
      currentFileContext,
      getFileInfo,
      ...(getFileContents && { getFileContents }),
      ...(putFileContents && { putFileContents })
    })
  )

  return {
    currentFileContext,
    getFileInfo,
    wrapper: shallowMount(AppWrapper, {
      props: {
        applicationId,
        wrappedComponent
      },
      slots: {
        default: '<div class="wrapped-app" />'
      },
      global: {
        plugins: [
          ...defaultPlugins({
            piniaOptions: {
              appsState: { apps: { [applicationId]: { id: applicationId, name: 'Text Editor' } } }
            }
          })
        ],
        mocks,
        provide: mocks
      }
    })
  }
}
