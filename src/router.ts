// Minimal hash router: #/openings, #/openings/train, #/tactics, #/play.
// The first segment picks the route; the rest is passed to the view.
// Each view mounts into a container and returns a cleanup function.

export type Cleanup = () => void;
export type View = (el: HTMLElement, sub: string[]) => Cleanup | void;

export interface Route {
  path: string;
  label: string;
  view: View;
}

export function startRouter(routes: Route[], outlet: HTMLElement, onChange: (path: string) => void): void {
  let cleanup: Cleanup | void;

  const render = () => {
    const [path, ...sub] = location.hash.replace(/^#\/?/, '').split('/');
    const route = routes.find((r) => r.path === path);
    if (!route) {
      location.replace(`#/${routes[0].path}`);
      return;
    }
    cleanup?.();
    outlet.replaceChildren();
    cleanup = route.view(outlet, sub.filter(Boolean));
    onChange(route.path);
  };

  window.addEventListener('hashchange', render);
  render();
}
