---
name: backend-specs
description: Rules for creating and editing backend components with Go. Use when making changes to Go backend.
---

## Tech Stack
- **Language**: Go


## Project Structure
- `main.go`: The entry point. Registers events and services, creates windows.
- `backend/`: Contains domain service packages (cmd, config, steam, etc.).


## Development Guidelines
**Separation of Concerns**: Keep business logic in `backend/src/internal` subpackages by domain.
- **Type and interface**: This should be at the top of the file just after the imports. Types and interfaces should be separated. New type or interface should be at the bottom of the last. Also variables should be at the top
- **Method and Functions**: Methods should sit above all functions. Private methods and functions should sit below each respective group
- **Formatting**: Always run `gofmt` after changes
- **Logical spacing**: Use blank lines to separate independent phases at the current scope. Keep an operation and its immediately following error check together; do not insert a blank line inside a related validation, retry, or cleanup sequence.
- **If statements**: After a completed `if` block, add a blank line before the next statement when it begins a new logical phase at that scope. Apply the same rule inside nested blocks when appropriate. Keep `if`/`else` chains, related validations, retries, and other steps in the same operation together without forced blank lines.
- **Nesting**: Consecutive and nested `if` statements are acceptable when they keep one cohesive operation local. Use logical spacing to separate distinct steps within and around the conditional. Extract a helper only when the block represents an independent responsibility or the surrounding function remains difficult to follow; do not extract solely to reduce nesting.
- **Deferred cleanup**: Keep resource acquisition and its `defer` together. Add a blank line before the next independent phase, but keep the `defer` adjacent to immediately related use or validation of that resource.


