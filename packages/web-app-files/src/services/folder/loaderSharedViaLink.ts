import { FolderLoader, FolderLoaderTask, TaskContext } from '../folder'
import { Router } from 'vue-router'
import { useTask } from 'vue-concurrency'
import { isLocationSharesActive } from '@ownclouders/web-pkg'
import { UiError, buildOutgoingShareResource, call } from '@ownclouders/web-client'

export class FolderLoaderSharedViaLink implements FolderLoader {
  public isEnabled(): boolean {
    return true
  }

  public isActive(router: Router): boolean {
    return isLocationSharesActive(router, 'files-shares-via-link')
  }

  public getTask(context: TaskContext): FolderLoaderTask {
    const { userStore, spacesStore, clientService, configStore, resourcesStore } = context

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    return useTask(function* (signal1, signal2, spaceId?: string) {
      resourcesStore.clearResourceList()
      resourcesStore.setAncestorMetaData({})

      if (configStore.options.routing.fullShareOwnerPaths) {
        yield spacesStore.loadMountPoints({
          graphClient: clientService.graphAuthenticated,
          signal: signal1
        })
      }

      yield spacesStore.loadSpacesByType('project', {
        graphClient: clientService.graphAuthenticated,
        signal: signal1
      })

      const value = yield* call(
        clientService.graphAuthenticated.driveItems
          .listSharedByMe({
            signal: signal1,
            ...(spaceId && { params: { spaceId } })
          })
          .catch((e) => {
            const status = e.response?.status
            if (spaceId && (status === 403 || status === 404)) {
              throw new UiError()
            }
            throw e
          })
      )

      const resources = value
        .filter((s) => s.permissions.some(({ link }) => !!link))
        .map((driveItem) =>
          buildOutgoingShareResource({
            driveItem,
            user: userStore.user,
            serverUrl: configStore.serverUrl
          })
        )

      resourcesStore.initResourceList({ currentFolder: null, resources })
    })
  }
}
