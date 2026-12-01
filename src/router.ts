// Minimal hash router: #/openings, #/tactics, #/play.
// Each view mounts into a container and returns a cleanup function.

export type Cleanup = () => void;
export type View = (el: HTMLElement) => Cleanup | void;

export interface Route {
  path: string;
  label: string;
  view: View;
}

export function startRouter(routes: Route[], outlet: HTMLElement, onChange: (path: string) => void): void {
  let cleanup: Cleanup | void;

  const render = () => {
    const path = location.hash.replace(/^#\/?/, '').split('/')[0];
    const route = routes.find((r) => r.path === path);
    if (!route) {
      location.replace(`#/${routes[0].path}`);
      return;
    }
    cleanup?.();
    outlet.replaceChildren();
    cleanup = route.view(outlet);
    onChange(route.path);
  };

  window.addEventListener('hashchange', render);
  render();
}
