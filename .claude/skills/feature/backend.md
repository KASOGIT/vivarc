# Backend guide

Read this file only when the change matches a backend signal of the feature or debug skill (an HTTP route or handler, a database schema, migration or repository, a queue consumer or producer). Other work never reads it.

## RED (step 3)

- Test at the boundary: call the route or handler as a client would, and check the response and the stored state. Reach the store through the real adapter (a test database, a temp file) or an in-memory fake of the port; never mock the repository's internals.
- Every new or changed route or handler gets a scenario for its rejection path, even when the requirement names only the happy path: invalid input (empty, too long, wrong type) answers the 4xx status and persists nothing. Missing resources answer 404.
- Repeated calls: when the operation should be idempotent (a PUT, a retried consumer message), a scenario sends it twice and checks one effect.
- Expected status codes and payloads come from the requirement or the API contract, never from the handler.

## GREEN (step 4)

- Validate input at the handler, before any write. Keep the store behind the existing repository or adapter: copy the nearest existing route for structure, error shape and status codes.
- A schema change is a new migration numbered after the last one; a committed migration is never edited.
- A migration on existing data, a change to auth, or a new external call that sends or moves value is on the escalation list: stop at the spec and ask.

## Debug

- Reproduce through the boundary first (the request that fails), then narrow to the handler, the repository or the migration.
- A bug in stored data is fixed in code plus, when existing rows are wrong, a data migration: that is escalation, so report it and ask before writing it.
