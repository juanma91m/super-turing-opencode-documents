# Standard workflow

## Execution ownership

- `documenter` handles routine planning and rendering directly when the request, evidence, template and spec are sufficiently defined. There is no mandatory `artifact-planner` → `artifact-renderer` chain. Page count, “brief” and multiple output formats are not delegation triggers by themselves; ask for material missing information instead of inventing it.
- `artifact-planner` is optional for complex editorial design, coordinated deliverables, useful separate planning context or an explicit planning request. It returns a preliminary spec and missing information, without writing files or rendering.
- `artifact-renderer` is optional from a validated spec when isolation, a batch, focused iteration or an explicit render-only request warrants separate context. Specialist handoffs carry a bounded brief plus relevant evidence/spec/asset paths, requested outputs, constraints and checks; the renderer must not change facts or meaning. Neither specialist may delegate further.
- Independent review by the `visual-qa` agent remains required for every page/slide, including directly rendered work. The renderer cannot approve its own output; structural checks, conversions and receipts do not replace perceptual review. Keep the three-cycle limit and report unresolved findings.
- `/artifact-preview` and `/artifact-check` inspect existing artifacts; do not generate or rerender unless requested. Interactive `/canvas`, legacy QMD/Quarto publication (including ODT) and attachment reading retain their separate entry points and permissions. If the active role cannot dispatch to `documenter`, use an authorized mode/command or report the boundary, never broaden its Task permissions.

## Required stages

1. Identify purpose, audience, confidentiality, organizational or academic context, and requested formats.
2. Retrieve durable user preferences when available. Apply only preferences whose scope matches the current context; never transfer a work brand into academic or unrelated material. If context is ambiguous and identity would materially change, ask instead of guessing.
3. For organizational work, resolve any approved brand profile and private template asset from durable memory. Keep only criteria, identifiers, local paths, checksums and usage constraints in memory; keep binary assets in private machine-local storage outside Git. Verify existence and checksum when recorded, and never copy a private asset into this generic addon or a project repository.
4. Select the closest approved template, form pattern and brand tokens. Treat preferences as a starting hypothesis, not permission to bypass source assets or explicit brand guidance. If no output format is specified for a distributable document, default to editable DOCX plus PDF.
5. Interpret “brief” and “concise” as removing information that does not serve the audience or purpose. Do not infer a fixed page count unless the prompt or context supplies one.
6. Build a conclusion-led storyline and `DocumentSpec`.
7. Validate sources, assets and schema.
8. Generate chart/diagram assets.
9. Render with local Typst, PptxGenJS and/or docx.js.
10. Run structural checks and generate previews.
11. Inspect every page/slide using `visual-qa`; compare requested formats for hierarchy, density and semantic parity rather than pixel identity.
12. Apply layout/content-structure fixes without changing facts.
13. Repeat at most three times and report any remaining issue.
14. Publish under `artifact-studio/artifacts/output/`.
