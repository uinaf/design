---
name: uinaf-design
description: "Route uinaf interface, brand-asset, and repository-copy work through the live design.uinaf.dev contract. For uinaf's own sites and internal tools only; products for people outside uinaf have their own design. Carries workflow, not design rules."
disable-model-invocation: true
---

# uinaf design

## Workflow

**Repository icons:** follow the [illustration guide](https://design.uinaf.dev/preview/brand-repository-icons.html)
and run the owning repository's checks after approval. Skip the UI workflow below.

1. **Keep implementation with its owner.** Put product-specific UI and copy
   in that product's repository.
2. **Fetch one live source before writing.** Read
   `https://design.uinaf.dev/llms.txt`, choose the one relevant link, and fetch
   it. Use `/design.md` for voice and general guidance and `/readme.md` for
   package setup. If the guide is unreachable, stop and report the missing
   design context.
3. **Reuse the shipped system.** Import `@uinaf/design/css`, copy the fetched
   structure, and adapt content.
4. **Finish through the owning repo's gate.** Run its existing
   `design:check` script through the repo's declared package manager. If the
   script is missing, follow `/readme.md` and ask before adding dependencies or
   a ratchet baseline.
