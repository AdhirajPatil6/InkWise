import type { RouteObject } from 'react-router-dom';

export const workbenchRoutes = [
  {
    path: '/chat',
    lazy: () => import('./pages/workspace/chat/index'),
  },
  {
    path: '/research',
    lazy: () => import('./pages/workspace/research/dashboard/index'),
  },
  {
    path: '/research/projects',
    lazy: () => import('./pages/workspace/research/projects/index'),
  },
  {
    path: '/research/projects/:projectId',
    lazy: () => import('./pages/workspace/research/projects/index'),
  },
  {
    path: '/research/library',
    lazy: () => import('./pages/workspace/research/library/index'),
  },
  {
    path: '/research/reader/:paperId',
    lazy: () => import('./pages/workspace/research/reader/index'),
  },
  {
    path: '/research/studio',
    lazy: () => import('./pages/workspace/research/studio/index'),
  },
  {
    path: '/research/studio/:docId',
    lazy: () => import('./pages/workspace/research/studio/index'),
  },
  {
    path: '/research/literature',
    lazy: () => import('./pages/workspace/research/literature/index'),
  },
  {
    path: '/research/references',
    lazy: () => import('./pages/workspace/research/references/index'),
  },
  {
    path: '/research/tasks',
    lazy: () => import('./pages/workspace/research/tasks/index'),
  },
  {
    path: '/research/architect',
    lazy: () => import('./pages/workspace/research/architect/index'),
  },
  {
    path: '/research/insights',
    lazy: () => import('./pages/workspace/research/insights/index'),
  },
  {
    path: '/lifepages',
    lazy: () => import('./pages/workspace/lifepages/index'),
  },
  {
    path: '/lifepages/new',
    lazy: () => import('./pages/workspace/lifepages/new-journal'),
  },
  {
    path: '/lifepages/:journalId',
    lazy: () => import('./pages/workspace/lifepages/journal-editor'),
  },
  {
    path: '/all',
    lazy: () => import('./pages/workspace/all-page/all-page'),
  },
  {
    path: '/collection',
    lazy: () => import('./pages/workspace/all-collection'),
  },
  {
    path: '/collection/:collectionId',
    lazy: () => import('./pages/workspace/collection/index'),
  },
  {
    path: '/tag',
    lazy: () => import('./pages/workspace/all-tag'),
  },
  {
    path: '/tag/:tagId',
    lazy: () => import('./pages/workspace/tag'),
  },
  {
    path: '/trash',
    lazy: () => import('./pages/workspace/trash-page'),
  },
  {
    path: '/:pageId',
    lazy: () => import('./pages/workspace/detail-page/detail-page'),
  },
  {
    path: '/:pageId/attachments/:attachmentId',
    lazy: () => import('./pages/workspace/attachment/index'),
  },
  {
    path: '/journals',
    lazy: () => import('./pages/workspace/journals'),
  },
  {
    path: '/settings',
    lazy: () => import('./pages/workspace/settings'),
  },
  {
    path: '*',
    lazy: () => import('./pages/404'),
  },
] satisfies RouteObject[];
