import { setupServer } from "msw/node";

const LOCAL = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Answers `fetch` from this process with the test's own handlers and refuses the rest.
 * MSW's `"error"` setting isn't enough: it lets addresses ending in `.json` or `.xml` through.
 */
export const network = setupServer();
/** What was refused. The code under test may have caught the failure, so journeys check this. */
export const refusedRequests: string[] = [];
network.listen({
  onUnhandledFrame({ frame }) {
    const { request } = frame.data as { request?: Request };
    if (request && LOCAL.includes(new URL(request.url).hostname)) return;
    refusedRequests.push(request?.url ?? "a WebSocket");
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- MSW turns it into a failed fetch
    throw Response.error();
  },
});
