# Multimedia Engineer

- Desktop workstation: Electron main owns filesystem, dialogs and child processes. React renderer never imports Node or Electron. Expose only typed, narrow methods through the sandboxed preload.
- `src/shared`: serializable contracts and validation; `src/main`: adapters, registry, execution and storage; `src/renderer`: views and instruments. Keep these boundaries.
- Run external tools with `spawn`, argument arrays, `shell: false`, timeouts and bounded output. Never evaluate user commands. Files are authorized by native dialogs; renderer uses asset IDs.
- Report observed metadata separately from derived or unknown values. Do not populate charts or capabilities with fake data.
- FFmpeg availability is build-specific. Curated operation schemas must be gated by detected encoders/muxers. Unknown introspection rows are ignored and diagnosed.
- UI: Spanish, compact graphite panels, cyan instrumentation, clear empty/error states. Keep workspace layout separate from asset and operation state.
- Validate with `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e`. Integration tests use generated media; missing external tools must be reported explicitly.
- Do not redistribute FFmpeg binaries without reviewing the exact build's licensing. No JPEG AI support is claimed.
