# State lifecycles

## Overlapping requests

A list load can be superseded by a newer one. Keep a request counter in the creator closure, bump it per call, and ignore results and errors from older calls. Loading flags clear only for the newest request.

## Paged histories

A history that only grows is read newest page first and older pages by cursor (`ChatService`). Every read of the newest page, whether a refresh, a send result or a reconnect poll, merges into the pages already loaded by id and by the server's `sequence`, never by arrival order or date. Before merging, read the pages between the newest one and what is loaded; when one cannot be read, show the newest page alone, because a hole looks like lost messages. Ignore an older page whose cursor is no longer the current one.

## Revisits

Every section except chat keeps its last data when its screen goes away, so coming back paints at once, and every visit still fetches it again. Show the skeleton only when there is nothing to keep. Clear the data before the request when what the URL names changed (search, filters, month); a money screen also checks at render that the month it holds is the one it shows. Until that fetch succeeds the rows may be out of date, and they stay so if it fails, so never open one of them for editing: fetch that record alone (`loadTodo`, `loadNote`), or wait for the list (`isKanbanStale`, `isMonthlyExpenseStale`, `isCashFlowStale`). The same holds for anything that sends kept values back, such as a tag's name and color or the order of the columns. A refetch that overlaps an edit must not win over it. In todos, notes, kanban and artifacts the edit does not wait for it either: put the server's answer in the list, clear the submitting flag, and let the refetch run again on its own. Bills and cash flow do wait for it. Confirming access works the same way: only a signed-in screen on display calls `confirmWebAccess`, from an effect, so the server never remembers it for another user.

## Mutation consistency

Choose one path per mutation: accept the authoritative entity the server returns, refresh because the backend owns ordering or generated fields, or acknowledge an optimistic item and reconcile it through a stream event by its correlation id. Never update from the response and then refetch by habit.

## Optimistic items

Use them only when latency hurts and there is a deterministic reconciliation key. An optimistic item has a client correlation id, a visible pending or failed state, exact reconciliation and a rollback. Never let a failed optimistic item look confirmed.

A dropped connection is not a failed send. A repository that cannot confirm the outcome returns `undefined` instead of throwing; the service then reads the authoritative snapshot until the item's correlation id is answered, sends it again with the same id when the server never got it, and gives up with its own error at a deadline. Roll back only when the server rejected the item and the snapshot does not have it: a failure reported after the server saved the item keeps it on screen (`ChatService.submitMessage`).

## Streams

The repository owns parsing, the idle timeout and telling a lost connection from a rejection; the service owns connection state and reduces events by persisted id; the view renders status. Key each subscription by the conversation it belongs to; opening another one cancels the previous one and ignores late callbacks. Reduce updates by exact id, never by "the most plausible item". Batch high-frequency progress (`createChatProgressBatcher`) before it reaches the store.

## Media and devices

Recorder, device and timer handles live inside a gateway adapter; a ref holds only the session or cleanup handle. Clean up tracks, timers and object URLs explicitly. Device discovery never mixes with message reduction.

## Server rendering

Never write request-specific data into the process-global store during server render. Request data travels through route context and is hydrated into the browser store by an explicit action (`hydratePrefs`). Later hydration calls say whether they replace, merge or ignore.

## Browser storage

Services do not know cookie names or storage keys; a `Cookie*` or `Storage*` gateway does. Cookie parsing that the server also needs lives in `src/contracts`.

## Resets

A restartable workflow has an explicit reset that clears only what it owns: selections, drafts, fetched collections, flags, optimistic items, subscriptions and media handles. Stop subscriptions before clearing the state that names them. Signing out runs every module's reset.
