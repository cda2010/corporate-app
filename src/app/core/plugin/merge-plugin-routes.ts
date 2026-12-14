import { Route, Routes } from '@angular/router';

/**
 * Fusionne les routes plugins dans les enfants de `/app`.
 * Préserve les paths existants (pas d’écrasement).
 */
export function mergePluginRoutes(shell: Routes, pluginRoutes: Route[]): Routes {
  if (!pluginRoutes.length) return shell;

  return shell.map((route) => {
    if (route.path !== 'app' || !route.children?.length) {
      return route;
    }

    const children = [...route.children];
    const existing = new Set(children.map((c) => c.path));
    const toAdd = pluginRoutes.filter((r) => r.path != null && !existing.has(r.path));
    if (!toAdd.length) {
      return route;
    }

    const redirectIdx = children.findIndex((c) => c.path === '' && !!c.redirectTo);
    if (redirectIdx >= 0) {
      children.splice(redirectIdx + 1, 0, ...toAdd);
    } else {
      children.push(...toAdd);
    }

    return { ...route, children };
  });
}
