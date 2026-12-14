import type { Decorator } from "@storybook/react-vite";
import { createMemoryRouter, RouterProvider, useRouteError } from "react-router";

/** Per-story router setup, read from `parameters.router`. */
export type RouterParameters = { initialEntries?: string[]; path?: string } | false;

/**
 * Hands a story's render error on instead of showing the router's own error
 * page, so a broken story fails the way it would with no router around it:
 * Storybook shows the error, the smoke test fails, and a docs preview reports
 * it as unavailable.
 */
function RethrowStoryError(): never {
  throw useRouteError();
}

/**
 * Every story renders inside one memory data router, so `Link`, `NavLink`,
 * `useNavigate`, and `useFetcher` work without each story wiring its own.
 *
 * A router inside a router throws, so stories never wrap themselves: they set
 * `parameters.router` to choose the starting URL, or `false` for the rare
 * story that renders its own router on purpose.
 */
export const withRouter: Decorator = (Story, context) => {
  const options = context.parameters.router as RouterParameters | undefined;
  if (options === false) return <Story />;
  const router = createMemoryRouter(
    [{ path: options?.path ?? "*", element: <Story />, errorElement: <RethrowStoryError /> }],
    { initialEntries: options?.initialEntries ?? ["/"] },
  );
  return <RouterProvider router={router} />;
};
