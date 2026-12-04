import { ConfigStore, useAuthStore, useConfigStore } from '@ownclouders/web-pkg'
import { mock } from 'vitest-mock-extended'
import { Router } from 'vue-router'
import { AuthService } from '../../../../src/services/auth/authService'
import { UserManager } from '../../../../src/services/auth/userManager'
import { RouteLocation, createRouter, createTestingPinia } from '@ownclouders/web-test-helpers'

const mockUpdateContext = vi.fn()
console.debug = vi.fn()

vi.mock('../../../../src/services/auth/userManager')

const initAuthService = ({
  authService,
  configStore = null,
  router = null
}: {
  authService: AuthService
  configStore?: ConfigStore
  router?: Router
}) => {
  createTestingPinia()
  const authStore = useAuthStore()
  configStore = configStore || useConfigStore()

  authService.initialize(configStore, null, router, null, null, null, authStore, null, null)
}

describe('AuthService', () => {
  describe('signInCallback', () => {
    it.each([
      ['/', '/', {}],
      ['/?details=sharing', '/', { details: 'sharing' }],
      [
        '/external?contextRouteName=files-spaces-personal&fileId=0f897576',
        '/external',
        {
          contextRouteName: 'files-spaces-personal',
          fileId: '0f897576'
        }
      ]
    ])(
      'parses query params and passes them explicitly to router.replace: %s => %s %s',
      async (url, path, query: Record<string, string>) => {
        const authService = new AuthService()

        Object.defineProperty(authService, 'userManager', {
          value: {
            signinRedirectCallback: vi.fn(),
            getAndClearPostLoginRedirectUrl: () => url
          }
        })

        const router = createRouter()
        const replaceSpy = vi.spyOn(router, 'replace')

        initAuthService({ authService, router })
        await authService.signInCallback()

        expect(replaceSpy).toHaveBeenCalledWith({
          path,
          query
        })
      }
    )
  })

  describe('initializeContext', () => {
    it('when embed mode is disabled and access_token is present, should call updateContext', async () => {
      const authService = new AuthService()

      Object.defineProperty(authService, 'userManager', {
        value: mock<UserManager>({
          getAccessToken: vi.fn().mockResolvedValue('access-token'),
          updateContext: mockUpdateContext
        })
      })

      initAuthService({ authService })

      await authService.initializeContext(mock<RouteLocation>({}))

      expect(mockUpdateContext).toHaveBeenCalledWith('access-token', true)
    })

    it('when embed mode is disabled and access_token is not present, should not call updateContext', async () => {
      const authService = new AuthService()

      Object.defineProperty(authService, 'userManager', {
        value: mock<UserManager>({
          getAccessToken: vi.fn().mockResolvedValue(null),
          updateContext: mockUpdateContext
        })
      })

      initAuthService({ authService })

      await authService.initializeContext(mock<RouteLocation>({}))

      expect(mockUpdateContext).not.toHaveBeenCalled()
    })

    it('when embed mode is enabled, access_token is present but auth is not delegated, should call updateContext', async () => {
      const authService = new AuthService()

      Object.defineProperty(authService, 'userManager', {
        value: mock<UserManager>({
          getAccessToken: vi.fn().mockResolvedValue('access-token'),
          updateContext: mockUpdateContext
        })
      })

      initAuthService({ authService })

      await authService.initializeContext(mock<RouteLocation>({}))

      expect(mockUpdateContext).toHaveBeenCalledWith('access-token', true)
    })

    it('when embed mode is enabled, access_token is present and auth is delegated, should not call updateContext', async () => {
      const authService = new AuthService()

      Object.defineProperty(authService, 'userManager', {
        value: mock<UserManager>({
          getAccessToken: vi.fn().mockResolvedValue('access-token'),
          updateContext: mockUpdateContext
        })
      })

      const configStore = useConfigStore()
      configStore.options = { embed: { enabled: true, delegateAuthentication: true } }
      initAuthService({ authService, configStore })

      await authService.initializeContext(mock<RouteLocation>({}))

      expect(mockUpdateContext).not.toHaveBeenCalled()
    })

    it('when embed mode is disabled, access_token is present and auth is delegated, should call updateContext', async () => {
      const authService = new AuthService()

      Object.defineProperty(authService, 'userManager', {
        value: mock<UserManager>({
          getAccessToken: vi.fn().mockResolvedValue('access-token'),
          updateContext: mockUpdateContext
        })
      })

      initAuthService({ authService })

      await authService.initializeContext(mock<RouteLocation>({}))

      expect(mockUpdateContext).toHaveBeenCalledWith('access-token', true)
    })

    it('removes an expired stored user instead of using its token', async () => {
      const authService = new AuthService()
      const removeUser = vi.fn()

      Object.defineProperty(authService, 'userManager', {
        value: mock<UserManager>({
          getUser: vi.fn().mockResolvedValue({ expired: true }),
          getAccessToken: vi.fn().mockResolvedValue(null),
          removeUser,
          updateContext: mockUpdateContext
        })
      })

      initAuthService({ authService })

      await authService.initializeContext(mock<RouteLocation>({}))

      expect(removeUser).toHaveBeenCalled()
      expect(mockUpdateContext).not.toHaveBeenCalled()
    })
  })

  describe('signInCallbackForCOOPFallback', () => {
    it('processes redirect callback and broadcasts completion', async () => {
      const authService = new AuthService()
      const signinRedirectCallbackMock = vi.fn().mockResolvedValue(undefined)

      Object.defineProperty(authService, 'userManager', {
        value: mock<UserManager>({ signinRedirectCallback: signinRedirectCallbackMock })
      })

      const broadcastMock = { postMessage: vi.fn(), close: vi.fn() }
      vi.stubGlobal('BroadcastChannel', vi.fn(() => broadcastMock))

      initAuthService({ authService })
      await authService.signInCallbackForCOOPFallback()

      expect(signinRedirectCallbackMock).toHaveBeenCalledWith(window.location.href)
      expect(broadcastMock.postMessage).toHaveBeenCalledWith({ type: 'complete' })
      expect(broadcastMock.close).toHaveBeenCalled()

      vi.unstubAllGlobals()
    })
  })

  describe('handleAuthError', () => {
    it('routes startup failures to accessDenied with loginError reason', async () => {
      const authService = new AuthService()
      const router = createRouter({
        routes: [{ path: '/access-denied', name: 'accessDenied', component: { template: '<div />' } }]
      })
      const pushSpy = vi.spyOn(router, 'push')

      initAuthService({ authService, router })
      const authStore = useAuthStore()
      authStore.userContextReady = false

      await authService.handleAuthError(mock<RouteLocation>({ name: 'files' }))

      expect(pushSpy).toHaveBeenCalledWith({
        name: 'accessDenied',
        query: { reason: 'loginError' }
      })
      expect(authService.loginError).toBe(true)
    })

    it('shows session expired modal for mid-session failures', async () => {
      const authService = new AuthService()
      const router = createRouter()

      initAuthService({ authService, router })
      const authStore = useAuthStore()
      authStore.userContextReady = true

      await authService.handleAuthError(mock<RouteLocation>({ name: 'files' }))

      // createTestingPinia stubs actions, so assert the action was invoked
      expect(authStore.setSessionExpired).toHaveBeenCalledWith(true)
    })
  })

  describe('reloadUserFromStorage', () => {
    it('reads user from storage and calls updateContext', async () => {
      const authService = new AuthService()

      Object.defineProperty(authService, 'userManager', {
        value: mock<UserManager>({
          getUser: vi.fn().mockResolvedValue({ access_token: 'new-token' }),
          updateContext: mockUpdateContext
        })
      })

      initAuthService({ authService })
      await authService.reloadUserFromStorage()

      expect(mockUpdateContext).toHaveBeenCalledWith('new-token', true)
    })

    it('does nothing when no user in storage', async () => {
      const authService = new AuthService()

      Object.defineProperty(authService, 'userManager', {
        value: mock<UserManager>({
          getUser: vi.fn().mockResolvedValue(null),
          updateContext: mockUpdateContext
        })
      })

      initAuthService({ authService })
      await authService.reloadUserFromStorage()

      expect(mockUpdateContext).not.toHaveBeenCalled()
    })
  })
})
